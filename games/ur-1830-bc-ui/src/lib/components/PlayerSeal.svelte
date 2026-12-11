<script lang="ts">
    import type { Color } from '@tabletop/common'
    import { Ink, SealFill, SealInk } from '$lib/utils/palette.js'
    import type { NationId } from '@tabletop/ur-1830-bc'
    import OwnershipMarker from './board/OwnershipMarker.svelte'
    import NationChip from './NationChip.svelte'

    let {
        name,
        color,
        money,
        markersLeft,
        lands,
        landValue,
        crowns,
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
        crowns: string[]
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
        <div><b>{markersLeft}</b><small>seals left</small></div>
    </div>
    {#if crowns.length > 0 || nations.length > 0 || held.length > 0}
        <div class="titles">
            {#each crowns as crown (crown)}<span class="crown">♛ {crown}</span>{/each}
            {#each nations as nationId (nationId)}<NationChip {nationId} />{/each}
            {#each held as offer (offer.nation)}<span
                    class="held"
                    title="Offer held on {offer.nation}">{offer.amount} on {offer.nation}</span
                >{/each}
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
    .titles {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        padding-bottom: 4px;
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
