<script lang="ts">
    import type { Color } from '@tabletop/common'
    import { KINGDOM_IDS, KINGDOMS, type KingdomId } from '@tabletop/ur-1830-bc'
    import { KingdomColor, KingdomInk } from '$lib/utils/palette.js'
    import OwnershipMarker from '../board/OwnershipMarker.svelte'

    // A player as their ownership marker: the card in their colour with its picture, and what
    // they hold.
    let {
        name,
        color,
        money,
        markersLeft,
        lands,
        landValue,
        crowns,
        nations,
        primogeniture,
        active
    }: {
        name: string
        color: Color | undefined
        money: number
        markersLeft: number
        lands: number
        landValue: number
        crowns: KingdomId[]
        nations: string[]
        primogeniture: boolean
        active: boolean
    } = $props()
</script>

<div class="player" class:active>
    <svg viewBox="-26 -26 52 52" class="marker" aria-hidden="true">
        <OwnershipMarker x={0} y={0} size={48} {color} />
    </svg>
    <div class="body">
        <div class="head">
            <span class="name">{name}</span>
            {#if primogeniture}<span class="pottage" title="Primogeniture">mess of pottage</span
                >{/if}
        </div>
        <div class="ledger">
            <span><b>{money}</b> SPL</span>
            <span><b>{lands}</b> lands · {landValue}</span>
            <span><b>{markersLeft}</b> markers</span>
        </div>
        {#if crowns.length > 0 || nations.length > 0}
            <div class="titles">
                {#each KINGDOM_IDS.filter((id) => crowns.includes(id)) as kingdomId (kingdomId)}
                    <span
                        class="crown"
                        style:background={KingdomColor[kingdomId]}
                        style:color={KingdomInk[kingdomId]}>♛ {KINGDOMS[kingdomId].name}</span
                    >
                {/each}
                {#each nations as nation (nation)}<span class="nation">{nation}</span>{/each}
            </div>
        {/if}
    </div>
</div>

<style>
    .player {
        display: flex;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 4px;
        background: #f4ecda;
        color: #2b2420;
        font-family: 'Ur Inter', sans-serif;
    }
    .player.active {
        outline: 3px solid #d9a24e;
        outline-offset: 2px;
    }
    .marker {
        flex-shrink: 0;
        width: 48px;
        height: 48px;
    }
    .body {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
    }
    .head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 6px;
    }
    .name {
        font-family: 'Ur Cinzel', serif;
        font-size: 17px;
        font-weight: 800;
    }
    .pottage {
        padding: 0 6px;
        border: 1px solid #8a5a1e;
        border-radius: 3px;
        font-size: 11px;
        font-weight: 600;
    }
    .ledger {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 12px;
        font-size: 13px;
    }
    .ledger b {
        font-size: 16px;
    }
    .titles {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        font-size: 12px;
        font-weight: 700;
    }
    .crown,
    .nation {
        padding: 0 6px;
        border-radius: 3px;
    }
    .nation {
        border: 1px dotted #cc4f7d;
        color: #8c2f55;
    }
</style>
