<script lang="ts">
    import type { Color } from '@tabletop/common'
    import { Ink, SealFill, SealInk } from '$lib/utils/palette.js'
    import { KINGDOMS, type KingdomId, type NationId } from '@tabletop/ur-1830-bc'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import { stateShape } from '$lib/utils/stateShape.js'
    import OwnershipMarker from './board/OwnershipMarker.svelte'
    import NationChip from './NationChip.svelte'

    let {
        name,
        color,
        money,
        markersLeft,
        lands,
        landValue,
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
        lands: number
        landValue: number
        states: { kingdomId: KingdomId; held: number; monarch: boolean }[]
        nations: NationId[]
        held?: { nation: string; amount: number }[]
        primogeniture: boolean
        active: boolean
    } = $props()

    const fill = $derived((color && SealFill[color]) ?? '#999')
    const ink = $derived((color && SealInk[color]) ?? Ink.bitumen)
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
            {name}
        </span>
        {#if primogeniture}
            <span class="pottage" title="Primogeniture">mess of pottage</span>
        {/if}
    </div>
    <div class="ledger">
        <div><b>{money}</b><small>SPL</small></div>
        <div><b>{lands}</b><small>lands · {landValue}</small></div>
        <div title="Ownership markers left to place">
            <b>{markersLeft}</b><small>markers</small>
        </div>
    </div>
    {#if states.length > 0 || nations.length > 0 || held.length > 0}
        <div class="holdings">
            {#if states.length > 0}
                <span class="label">Land</span>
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
                            {#if state.monarch}<span aria-hidden="true">♛</span>{/if}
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
        padding-top: 4px;
    }
    .name {
        display: flex;
        align-items: center;
        gap: 8px;
        font-family: 'Ur Cinzel', serif;
        font-weight: 800;
        font-size: 19px;
    }
    .pottage {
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
        grid-template-columns: repeat(3, auto);
        justify-content: space-between;
        column-gap: 8px;
        white-space: nowrap;
        padding: 2px 0 4px;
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
        opacity: 0.7;
    }
    .states {
        display: flex;
        flex-wrap: wrap;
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
    .titles {
        display: flex;
        flex-wrap: wrap;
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
