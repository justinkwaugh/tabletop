<script lang="ts">
    import { BuildingType, type Building } from '@tabletop/roads-and-boats'
    import { buildingArt } from '$lib/images/art.js'

    let { building, x, y, size }: { building: Building; x: number; y: number; size: number } =
        $props()

    const isMine = $derived(building.type === BuildingType.Mine)
    const left = $derived((building.ore?.gold ?? 0) + (building.ore?.iron ?? 0))

    const width = $derived((size * 98) / 126)
    const height = $derived((width * 478) / 280)
</script>

{#if isMine}
    <ellipse class="shadow" cx={x + 8} cy={y + height / 2 - 12} rx={width / 2 + 3} ry={width * 0.2}
    ></ellipse>
    <image href={buildingArt(building)} x={x - width / 2} y={y - height / 2} {width} {height}
    ></image>
    <ellipse
        class="top"
        cx={x}
        cy={y - height / 2 + width * 0.155}
        rx={width / 2 - 3}
        ry={width * 0.135}
    ></ellipse>
    <text
        class="left"
        {x}
        y={y - height / 2 + width * 0.155 + width * 0.13}
        font-size={width * 0.41}>{left}</text
    >
{:else}
    <rect class="shadow" x={x - size / 2 + 6} y={y - size / 2 + 7} width={size} height={size} rx="4"
    ></rect>
    <image href={buildingArt(building)} x={x - size / 2} y={y - size / 2} width={size} height={size}
    ></image>
    <rect class="rim" x={x - size / 2} y={y - size / 2} width={size} height={size} rx="3"></rect>
    {#if building.strengthened}
        <path
            class="proof"
            d="M{x - size / 2 - 7} {y - size / 2 - 7}h{size + 14}v{size + 14}h{-size - 14}Z"
        ></path>
    {/if}
{/if}

<style>
    .shadow {
        fill: #1d1713;
        fill-opacity: 0.5;
    }

    .rim {
        fill: none;
        stroke: #1d1713;
        stroke-width: 6;
    }

    .proof {
        fill: none;
        stroke: #d9d4c8;
        stroke-width: 7;
        stroke-dasharray: 16 5;
    }

    .top {
        fill: #efe7db;
    }

    .left {
        font-family: var(--rb-cut);
        font-weight: 900;
        text-anchor: middle;
        fill: #1d1713;
    }
</style>
