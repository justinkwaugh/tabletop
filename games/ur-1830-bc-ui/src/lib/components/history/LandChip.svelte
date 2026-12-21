<script lang="ts">
    import { KINGDOMS, hex, type HexId } from '@tabletop/ur-1830-bc'
    import { BOARD_TERRAIN } from '$lib/utils/boardArt.js'
    import { areaName } from '$lib/utils/areas.js'
    import { stateShape } from '$lib/utils/stateShape.js'
    import { StateColor } from '$lib/utils/palette.js'
    import { ZIGGURAT } from '../board/CityMark.svelte'

    // An area as the market strip shows land: its type's colour, a ziggurat for a city, and the
    // state it lies in. Several areas of one type in one state share a chip with their count.
    let { hexId, count = 1 }: { hexId: HexId; count?: number } = $props()

    const area = $derived(hex(hexId))
    const shape = $derived(stateShape(area.kingdom))
</script>

<span
    class="land"
    style:--land={BOARD_TERRAIN[area.terrain].paper}
    title={count > 1 ? `${count} × ${areaName(hexId)}` : areaName(hexId)}
>
    {#if count > 1}<b class="count">{count}×</b>{/if}
    {#if area.city}
        <svg class="city" viewBox="-44 -35 88 69" aria-label="city">
            <path d={ZIGGURAT} fill="currentColor"></path>
        </svg>
    {/if}
    <svg class="shape" viewBox={shape.viewBox} aria-hidden="true">
        <path
            d={shape.outline}
            fill={StateColor[area.kingdom]}
            stroke="#2b2420"
            stroke-width="14"
            stroke-linejoin="round"
            paint-order="stroke"
        ></path>
    </svg>
    <span class="name">{KINGDOMS[area.kingdom].name}</span>
</span>

<style>
    /* An inline block whose baseline is its text's, so it lines up with the words round it. */
    .land {
        display: inline-block;
        padding: 0 5px 0 4px;
        border-radius: 3px;
        background: var(--land);
        box-shadow: inset 0 0 0 1px rgba(28, 18, 12, 0.45);
        color: var(--ur-bitumen);
        font-size: 12px;
        font-weight: 600;
        line-height: 18px;
        white-space: nowrap;
    }
    .count {
        font-weight: 800;
    }
    .city {
        display: inline-block;
        width: 12px;
        height: 10px;
        vertical-align: -1px;
    }
    .shape {
        display: inline-block;
        width: 13px;
        height: 13px;
        vertical-align: -2px;
    }
</style>
