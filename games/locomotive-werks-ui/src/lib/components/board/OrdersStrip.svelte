<script lang="ts" module>
    // What a planned sale does to this row's dice: the die it sells to (by slot), the mark it gets
    // (✓ when it fills, →k when it drops), the same in words for the strip's name and, when it
    // fills, the face that lands in the Customer Base.
    export type SaleMarkView = { slot: number; mark: string; spoken: string; lands?: number }
</script>

<script lang="ts">
    import { locomotiveData, type LocomotiveSpace } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        BOX,
        CUSTOMER_BASE_X,
        DIE,
        FLOW_X,
        INITIAL_X,
        ROW_HEIGHT,
        STRIP_WIDTH,
        centredBaseline,
        existingOrderBox,
        rowTop
    } from '$lib/utils/boardLayout.js'
    import { locomotiveName } from '$lib/utils/locomotives.js'
    import { orderDieId } from '$lib/animators/shipmentDice.js'
    import { initialDieId } from '$lib/animators/diceRoll.js'
    import Die from './Die.svelte'

    // One row's dice: the Initial Orders box (dashed), the Existing Orders boxes, the flow mark and
    // the Customer Base, its top die with a ×n tag when it holds several. Empty boxes are faint
    // outlines. The dice keep the ids the dice animators look for. `rolls` previews the Initial
    // Orders die a chosen development rolls here; `sale` previews a planned sale.
    let {
        space,
        index,
        rolls = false,
        sale
    }: { space: LocomotiveSpace; index: number; rolls?: boolean; sale?: SaleMarkView } = $props()

    const gameSession = getGameSession()

    const top = $derived(rowTop(index))
    const middle = $derived(top + ROW_HEIGHT / 2)
    const boxTop = $derived(middle - BOX / 2)
    const boxes = $derived(locomotiveData(space.locomotiveId).customerBaseBoxes)
    const name = $derived(locomotiveName(space.locomotiveId))
    const TAG_HEIGHT = 13

    function tagWidth(text: string): number {
        return text.length * 6 + 8
    }
</script>

{#snippet tag(text: string, right: number, y: number, grey = false)}
    {@const width = tagWidth(text)}
    <g class="tag" class:grey aria-hidden="true">
        <rect x={right - width} {y} {width} height={TAG_HEIGHT} rx={TAG_HEIGHT / 2}></rect>
        <text x={right - width / 2} y={centredBaseline(y + TAG_HEIGHT / 2, 10)} text-anchor="middle"
            >{text}</text
        >
    </g>
{/snippet}

<svg
    class="strip"
    style:width="calc(var(--lw-strip-height) * {STRIP_WIDTH / ROW_HEIGHT})"
    viewBox="0 {top} {STRIP_WIDTH} {ROW_HEIGHT}"
    role="img"
    aria-label="{name} orders: initial {space.initialOrder ?? 'none'}, existing {space
        .existingOrders.length > 0
        ? space.existingOrders.join(', ')
        : 'none'}, customer base {space.customerBase.length}{sale
        ? `, sells to the ${space.existingOrders[sale.slot]}, ${sale.spoken}`
        : ''}"
>
    <rect class="box initial" x={INITIAL_X} y={boxTop} width={BOX} height={BOX} rx="5"></rect>
    {#each Array.from({ length: boxes }, (_, slot) => slot) as slot (slot)}
        <rect class="box" x={existingOrderBox(slot)} y={boxTop} width={BOX} height={BOX} rx="5"
        ></rect>
    {/each}
    <text class="flow" x={FLOW_X} y={centredBaseline(middle, 14)} text-anchor="middle">›</text>
    <rect class="box" x={CUSTOMER_BASE_X} y={boxTop} width={BOX} height={BOX} rx="5"></rect>

    <g id="lw-customer-base-{space.locomotiveId}">
        {#if space.customerBase.length > 0}
            <Die
                x={CUSTOMER_BASE_X + BOX / 2}
                y={middle}
                size={DIE}
                face={space.customerBase.at(-1) ?? 0}
            />
            {#if space.customerBase.length > 1}
                <g aria-label="{space.customerBase.length} dice in the Customer Base">
                    {@render tag(
                        `×${space.customerBase.length}`,
                        CUSTOMER_BASE_X + BOX + 8,
                        boxTop - 6,
                        true
                    )}
                </g>
            {/if}
        {/if}
    </g>
    {#if sale?.lands !== undefined}
        <g class="ghost" aria-hidden="true">
            <g opacity="0.4">
                <Die x={CUSTOMER_BASE_X + BOX / 2} y={middle} size={DIE} face={sale.lands} />
            </g>
            <rect x={CUSTOMER_BASE_X} y={boxTop} width={BOX} height={BOX} rx="5"></rect>
        </g>
    {/if}

    {#if space.initialOrder !== undefined}
        {@const dieId = initialDieId(space.locomotiveId)}
        <g id={dieId}>
            <Die
                x={INITIAL_X + BOX / 2}
                y={middle}
                size={DIE}
                face={space.initialOrder}
                id={dieId}
                reel={gameSession.reels[dieId]}
            />
        </g>
    {:else if rolls}
        <g class="rolls">
            <rect x={INITIAL_X} y={boxTop} width={BOX} height={BOX} rx="5"></rect>
            {@render tag('rolls', INITIAL_X + BOX + 10, boxTop - 6)}
        </g>
    {/if}

    {#if sale}
        <rect
            class="ring"
            x={existingOrderBox(sale.slot) - 3}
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
        <g id={dieId}>
            <Die
                x={existingOrderBox(slot) + BOX / 2}
                y={middle}
                size={DIE}
                {face}
                id={dieId}
                reel={gameSession.reels[dieId]}
            />
        </g>
    {/each}
    {#if sale}
        <g class="sale-mark">
            {@render tag(sale.mark, existingOrderBox(sale.slot) + BOX + 8, boxTop - 7)}
        </g>
    {/if}
</svg>

<style>
    .strip {
        display: block;
        flex: none;
        height: var(--lw-strip-height);
        overflow: visible;
    }

    .box {
        fill: none;
        stroke: var(--lw-line);
        stroke-width: 1;
    }

    .box.initial {
        stroke: var(--lw-dash);
        stroke-dasharray: 3 2.5;
    }

    .flow {
        fill: var(--lw-flow);
        font-family: var(--lw-serif);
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
        font-family: var(--lw-serif);
        font-size: 10px;
        font-weight: 700;
    }
</style>
