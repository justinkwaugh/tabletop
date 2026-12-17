<script lang="ts" module>
    // What a planned sale does to this row's dice: the die it sells to (by slot), the mark it gets
    // (✓ when it fills, →k when it drops), the same in words for the strip's name and, when it
    // fills, the face that lands in the Customer Base.
    export type SaleMarkView = { slot: number; mark: string; spoken: string; lands?: number }
</script>

<script lang="ts">
    import {
        generationExists,
        locomotiveData,
        type LocomotiveSpace
    } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        BOX,
        DIE,
        NARROW_STRIP,
        ROW_HEIGHT,
        WIDE_STRIP,
        centredBaseline,
        rowTop,
        type StripLayout
    } from '$lib/utils/boardLayout.js'
    import { locomotiveName } from '$lib/utils/locomotives.js'
    import { orderDieId } from '$lib/animators/shipmentDice.js'
    import { initialDieId } from '$lib/animators/diceRoll.js'
    import Die from './Die.svelte'

    // One row's dice: the Initial Orders box (dashed), the Existing Orders boxes, the flow mark and
    // the Customer Base, its top die with a ×n tag when it holds several. Empty boxes are faint
    // outlines. The dice keep the ids the dice animators look for. `rolls` previews the Initial
    // Orders die a chosen development rolls here; `sale` previews a planned sale.
    //
    // On the narrow strip (a phone) each order die keeps a standard place, three to a line and a
    // second line for a fourth and fifth, with no empty boxes; the Customer Base is one larger
    // pile. A locomotive not yet in play shows only its Initial Orders.
    let {
        space,
        index,
        layout = WIDE_STRIP,
        rolls = false,
        sale
    }: {
        space: LocomotiveSpace
        index: number
        layout?: StripLayout
        rolls?: boolean
        sale?: SaleMarkView
    } = $props()

    const gameSession = getGameSession()

    const top = $derived(rowTop(index))
    const middle = $derived(top + ROW_HEIGHT / 2)
    const boxTop = $derived(middle - BOX / 2)
    const narrow = $derived(layout === NARROW_STRIP)
    const market = $derived(!narrow || generationExists(space))
    const boxes = $derived(narrow ? 0 : locomotiveData(space.locomotiveId).customerBaseBoxes)
    const count = $derived(space.existingOrders.length)
    // The part of the strip the row shows, centred on its middle.
    const view = $derived(
        market
            ? {
                  left: narrow ? -1 : 0,
                  width: layout.width + (narrow ? 1 : 0),
                  height: layout.height
              }
            : { left: layout.initialX - 2, width: BOX + 4 + (rolls ? 10 : 0), height: ROW_HEIGHT }
    )
    // The Customer Base: its box and pile centred where the dice animators send a die.
    const baseCentre = $derived(layout.customerBaseX + BOX / 2)
    const baseBox = $derived(narrow ? layout.baseDie : BOX)
    const baseTop = $derived(middle - baseBox / 2)
    // Tags and the flow mark keep their drawn size on the narrow strip's smaller scale.
    const grow = $derived(layout.height / ROW_HEIGHT)
    const name = $derived(locomotiveName(space.locomotiveId))
    const TAG_HEIGHT = 13

    function tagWidth(text: string): number {
        return (text.length * 6 + 8) * grow
    }

    function lift(slot: number): string | undefined {
        const offset = layout.line(slot, count)
        return offset === 0 ? undefined : `translate(0 ${offset})`
    }
</script>

{#snippet tag(text: string, right: number, y: number, grey = false)}
    {@const width = tagWidth(text)}
    {@const height = TAG_HEIGHT * grow}
    <g class="tag" class:grey aria-hidden="true">
        <rect x={right - width} {y} {width} {height} rx={height / 2}></rect>
        <text
            x={right - width / 2}
            y={centredBaseline(y + height / 2, 10 * grow)}
            text-anchor="middle"
            font-size={10 * grow}>{text}</text
        >
    </g>
{/snippet}

<svg
    class="strip"
    class:narrow
    style:width="calc(var(--lw-strip-height) * {view.width / view.height})"
    style:aspect-ratio="{view.width} / {view.height}"
    viewBox="{view.left} {middle - view.height / 2} {view.width} {view.height}"
    role="img"
    aria-label="{name} orders: initial {space.initialOrder ?? 'none'}, existing {space
        .existingOrders.length > 0
        ? space.existingOrders.join(', ')
        : 'none'}, customer base {space.customerBase.length}{sale
        ? `, sells to the ${space.existingOrders[sale.slot]}, ${sale.spoken}`
        : ''}"
>
    {#if !narrow || space.initialOrder !== undefined || rolls}
        <rect class="box initial" x={layout.initialX} y={boxTop} width={BOX} height={BOX} rx="5"
        ></rect>
    {/if}
    {#each Array.from({ length: boxes }, (_, slot) => slot) as slot (slot)}
        <rect class="box" x={layout.box(slot)} y={boxTop} width={BOX} height={BOX} rx="5"></rect>
    {/each}
    {#if market}
        <text
            class="flow"
            x={layout.flowX}
            y={centredBaseline(middle, 14 * grow)}
            text-anchor="middle"
            font-size={14 * grow}>›</text
        >
        <rect
            class="box"
            x={baseCentre - baseBox / 2}
            y={baseTop}
            width={baseBox}
            height={baseBox}
            rx="5"
        ></rect>
    {/if}

    <g id="lw-customer-base-{space.locomotiveId}">
        {#if space.customerBase.length > 0}
            <Die
                x={baseCentre}
                y={middle}
                size={layout.baseDie}
                face={space.customerBase.at(-1) ?? 0}
            />
            {#if space.customerBase.length > 1}
                <g aria-label="{space.customerBase.length} dice in the Customer Base">
                    {@render tag(
                        `×${space.customerBase.length}`,
                        baseCentre + baseBox / 2 + 8 * grow,
                        baseTop - 6 * grow,
                        true
                    )}
                </g>
            {/if}
        {/if}
    </g>
    {#if sale?.lands !== undefined}
        <g class="ghost" aria-hidden="true">
            <g opacity="0.4">
                <Die x={baseCentre} y={middle} size={layout.baseDie} face={sale.lands} />
            </g>
            <rect x={baseCentre - baseBox / 2} y={baseTop} width={baseBox} height={baseBox} rx="5"
            ></rect>
        </g>
    {/if}

    {#if space.initialOrder !== undefined}
        {@const dieId = initialDieId(space.locomotiveId)}
        <g id={dieId}>
            <Die
                x={layout.initialX + BOX / 2}
                y={middle}
                size={DIE}
                face={space.initialOrder}
                id={dieId}
                reel={gameSession.reels[dieId]}
            />
        </g>
    {:else if rolls}
        <g class="rolls">
            <rect x={layout.initialX} y={boxTop} width={BOX} height={BOX} rx="5"></rect>
            {@render tag('rolls', layout.initialX + BOX + 10, boxTop - 6)}
        </g>
    {/if}

    {#if sale}
        <rect
            transform={lift(sale.slot)}
            class="ring"
            x={layout.box(sale.slot) - 3}
            y={boxTop - 3}
            width={BOX + 6}
            height={BOX + 6}
            rx="7"
            aria-hidden="true"
        ></rect>
    {/if}
    <!-- Last in the strip, so a die sliding to the Customer Base passes over the rest. -->
    {#each space.existingOrders as face, slot (slot)}
        {@const dieId = orderDieId(space.locomotiveId, slot)}
        <g transform={lift(slot)}>
            <g id={dieId}>
                <Die
                    x={layout.box(slot) + BOX / 2}
                    y={middle}
                    size={DIE}
                    {face}
                    id={dieId}
                    reel={gameSession.reels[dieId]}
                />
            </g>
        </g>
    {/each}
    {#if sale}
        <g class="sale-mark" transform={lift(sale.slot)}>
            {@render tag(sale.mark, layout.box(sale.slot) + BOX + 8, boxTop - 7)}
        </g>
    {/if}
</svg>

<style>
    /* As tall as the row's strip height, unless the cell is too narrow for it: then as wide as
       the cell, scaled evenly. */
    .strip {
        display: block;
        flex: none;
        max-width: 100%;
        height: auto;
        overflow: visible;
    }

    .box {
        fill: none;
        stroke: var(--lw-line);
        stroke-width: 1;
    }

    .box.initial,
    .narrow .box {
        stroke: var(--lw-dash);
        stroke-dasharray: 3 2.5;
    }

    .flow {
        fill: var(--lw-flow);
        font-family: var(--lw-words);
        font-size: 14px;
    }

    .ring {
        fill: none;
        stroke: var(--lw-gold);
        stroke-width: 2;
    }

    .ghost > rect,
    .rolls > rect {
        fill: none;
        stroke: var(--lw-gold);
        stroke-width: 1.5;
    }

    .rolls > rect {
        fill: var(--lw-gold-fill);
        stroke-dasharray: 4 2.5;
    }

    .tag rect {
        fill: var(--lw-gold);
    }

    .tag.grey rect {
        fill: var(--lw-tag-grey);
    }

    .tag text {
        fill: var(--lw-on-gold);
        font-family: var(--lw-figures);
        font-size: 10px;
        font-weight: 700;
    }

    .tag.grey text {
        fill: var(--lw-on-ink);
    }
</style>
