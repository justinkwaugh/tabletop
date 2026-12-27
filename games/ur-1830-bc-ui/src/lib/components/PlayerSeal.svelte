<script lang="ts">
    import Crown from './Crown.svelte'
    import type { Color } from '@tabletop/common'
    import { Ink, SealFill, SealInk } from '$lib/utils/palette.js'
    import { KINGDOMS, type KingdomId, type LandHolding, type NationId } from '@tabletop/ur-1830-bc'
    import { landCount } from '$lib/utils/areas.js'
    import { LAND_TYPE_NAME } from '$lib/utils/landTypes.js'
    import { BOARD_TERRAIN } from '$lib/utils/boardArt.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import { stateShape } from '$lib/utils/stateShape.js'
    import OwnershipMarker from './board/OwnershipMarker.svelte'
    import NationChip from './NationChip.svelte'

    let {
        name,
        color,
        money,
        markersLeft,
        landValue,
        landHoldings,
        states,
        nations,
        held = [],
        primogeniture,
        active
    }: {
        name: string
        color: Color | undefined
        money: number
        markersLeft: number
        landValue: number
        landHoldings: LandHolding[]
        states: { kingdomId: KingdomId; held: number; monarch: boolean }[]
        nations: NationId[]
        held?: { nation: string; amount: number }[]
        primogeniture: boolean
        active: boolean
    } = $props()

    const fill = $derived((color && SealFill[color]) ?? '#999')
    const ink = $derived((color && SealInk[color]) ?? Ink.bitumen)

    const holdingTitle = (holding: LandHolding) =>
        `${landCount(holding.type, holding.count)} · ${holding.value} SPL`
</script>

<!-- A player is their cylinder seal: rolled out, it shows their ownership marker, their name and holdings. -->
<div class="seal" class:active style:--seal={fill} style:--seal-ink={ink}>
    <div class="impression" aria-hidden="true"></div>
    <div class="head">
        <span class="name">
            {#if color}
                <svg class="picture" viewBox="-20 -20 40 40" aria-hidden="true">
                    <OwnershipMarker x={0} y={0} size={38} {color} />
                </svg>
            {/if}
            <span class="name-text" title={name}>{name}</span>
        </span>
        {#if primogeniture}
            <span class="pottage" title="Primogeniture">mess of pottage</span>
        {/if}
    </div>
    <div class="ledger">
        <div><b>{money}</b><small>SPL</small></div>
        <ul class="squares" aria-label="Land held by type">
            {#each landHoldings as holding (holding.type)}
                <li
                    class="square"
                    class:none={holding.count === 0}
                    style:--land={BOARD_TERRAIN[holding.type].paper}
                    title={holdingTitle(holding)}
                >
                    {holding.count}<span class="sr-only">{` ${LAND_TYPE_NAME[holding.type]}`}</span>
                </li>
            {/each}
        </ul>
        <div class="markers" title="Ownership markers left to place">
            {#if color}
                <svg viewBox="-10 -10 20 20" aria-hidden="true">
                    <OwnershipMarker x={0} y={0} size={18} {color} />
                </svg>
            {/if}
            <b>{markersLeft}</b><span class="sr-only">{' markers left'}</span>
        </div>
    </div>
    {#if states.length > 0 || nations.length > 0 || held.length > 0}
        <div class="holdings">
            {#if states.length > 0}
                <span class="label"
                    >Land<span class="label-value" title="What the land would sell for"
                        >{landValue} SPL</span
                    ></span
                >
                <ul class="states" aria-label="Land held by state">
                    {#each states as state (state.kingdomId)}
                        {@const shape = stateShape(state.kingdomId)}
                        {@const name = KINGDOMS[state.kingdomId].name}
                        <li
                            class="state"
                            style:background={StateColor[state.kingdomId]}
                            style:color={StateInk[state.kingdomId]}
                            title="{state.held} {state.held === 1
                                ? 'area'
                                : 'areas'} in {name}{state.monarch ? ', ruled as monarch' : ''}"
                        >
                            <svg viewBox={shape.viewBox} class="shape" aria-hidden="true">
                                <path d={shape.outline} fill="currentColor"></path>
                            </svg>
                            {#if state.monarch}<Crown />{/if}
                            <span class="state-name">{name}</span>
                            <b>{state.held}</b>
                        </li>
                    {/each}
                </ul>
            {/if}
            {#if nations.length > 0 || held.length > 0}
                <span class="label">Nations</span>
                <div class="titles">
                    {#each nations as nationId (nationId)}<NationChip {nationId} />{/each}
                    {#each held as offer (offer.nation)}<span
                            class="held"
                            title="Offer held on {offer.nation}"
                            >{offer.amount} on {offer.nation}</span
                        >{/each}
                </div>
            {/if}
        </div>
    {/if}
    <div class="impression" aria-hidden="true"></div>
</div>

<style>
    .seal {
        background: var(--seal);
        color: var(--seal-ink);
        border: 2px solid var(--ur-bitumen);
        border-radius: 22px / 50%;
        padding: 0 18px;
        font-family: 'Ur Inter', sans-serif;
    }
    .seal.active {
        outline: 4px solid var(--ur-gold);
        outline-offset: 2px;
    }
    /* The rolled-out border of a cylinder seal: a band of wedges. */
    .impression {
        height: 9px;
        margin: 0 -4px;
        background-image: repeating-linear-gradient(
            -60deg,
            transparent 0 5px,
            color-mix(in srgb, var(--seal-ink) 45%, transparent) 5px 7px
        );
    }
    .head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding-top: 4px;
    }
    /* A long name gives way to the mess of pottage: it ends in an ellipsis, the badge stays whole. */
    .name {
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        font-family: 'Ur Cinzel', serif;
        font-weight: 800;
        font-size: 19px;
    }
    .label-value {
        display: block;
        font-size: 12px;
        letter-spacing: 0;
        text-transform: none;
        line-height: 14px;
        white-space: nowrap;
        color: var(--seal-ink);
    }
    .name-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .pottage {
        flex: none;
        white-space: nowrap;
        font-size: 11px;
        font-weight: 700;
        background: var(--ur-shell);
        color: var(--ur-bitumen);
        border-radius: 999px;
        padding: 0 7px;
    }
    .picture {
        flex: none;
        width: 30px;
        height: 30px;
    }
    .ledger {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        column-gap: 6px;
        white-space: nowrap;
        padding: 2px 0 6px;
    }
    .ledger b {
        font-size: 18px;
    }
    .ledger small {
        margin-left: 3px;
        font-size: 11px;
        font-weight: 600;
        opacity: 0.8;
    }
    .markers {
        justify-self: end;
        display: flex;
        align-items: center;
        gap: 3px;
    }
    .markers svg {
        width: 16px;
        height: 16px;
    }
    /* What the player holds, under a hairline: a small caps label down the left of each row. */
    .holdings {
        display: grid;
        /* One label width on every card, so the chips line up from card to card. */
        grid-template-columns: 56px 1fr;
        column-gap: 6px;
        row-gap: 6px;
        border-top: 1px solid color-mix(in srgb, var(--seal-ink) 28%, transparent);
        padding: 6px 0 6px;
    }
    .label {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        line-height: 18px;
        color: color-mix(in srgb, var(--seal-ink) 70%, transparent);
    }
    /* Packed to the top: the label beside them runs to two lines, and a single row of pills
       would otherwise stretch to its height. */
    .states {
        display: flex;
        flex-wrap: wrap;
        align-content: flex-start;
        gap: 4px;
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: 12px;
        font-weight: 700;
    }
    .state {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border-radius: 4px;
        box-shadow: 0 0 0 1px rgba(28, 18, 12, 0.55);
        padding: 0 6px 0 4px;
        line-height: 18px;
    }
    .state .shape {
        flex: none;
        width: 14px;
        height: 14px;
    }
    .state b {
        font-size: 13px;
    }
    .squares {
        display: flex;
        align-items: center;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .square {
        display: inline-grid;
        place-items: center;
        min-width: 20px;
        height: 20px;
        padding: 0 2px;
        border-radius: 3px;
        background: var(--land);
        box-shadow: inset 0 0 0 1.5px rgba(28, 18, 12, 0.75);
        color: var(--ur-bitumen);
        font-size: 13px;
        font-weight: 800;
    }
    .square.none {
        color: color-mix(in srgb, var(--ur-bitumen) 40%, transparent);
        background: color-mix(in srgb, var(--land) 40%, transparent);
        box-shadow: inset 0 0 0 1px rgba(28, 18, 12, 0.2);
    }
    .titles {
        display: flex;
        flex-wrap: wrap;
        align-content: flex-start;
        gap: 4px;
        font-size: 12px;
        font-weight: 700;
    }
    .titles span.held {
        background: none;
        border: 1.5px dashed currentColor;
        color: inherit;
        padding: 0 5px;
    }
    .titles span {
        background: var(--ur-shell);
        color: var(--ur-bitumen);
        border-radius: 4px;
        padding: 0 6px;
    }
</style>
