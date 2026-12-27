<script lang="ts">
    import type { Standing } from '$lib/map/arrangement.js'
    import { goodArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SILHOUETTES } from '$lib/pieces/silhouettes.js'
    import { GAP, SLOT, standLayout } from '$lib/pieces/standLayout.js'
    import PieceShape from './PieceShape.svelte'

    let { stand, held = false }: { stand: Standing; held?: boolean } = $props()

    const session = getGameSession()

    const piece = $derived(stand.transporters[0])
    const fill = $derived(session.colorOf(piece.playerId))
    const { slots, across, pieceHeight, holdWidth, holdHeight, top, holdTop } = $derived(
        standLayout(piece)
    )
    const cargo = $derived(
        piece.cargo.flatMap(({ good, count }) => Array.from({ length: count }, () => good))
    )
    const slotAt = $derived((index: number) => ({
        x: -holdWidth / 2 + GAP + 2 + (index % across) * (SLOT + GAP),
        y: holdTop + GAP + 1 + Math.floor(index / across) * (SLOT + GAP)
    }))
</script>

<g transform="translate({stand.at.x.toFixed(1)} {stand.at.y.toFixed(1)}) scale({stand.scale})">
    <rect class="hold" x={-holdWidth / 2} y={holdTop} width={holdWidth} height={holdHeight} rx="6"
    ></rect>
    {#each { length: slots } as _, index (index)}
        {@const { x, y } = slotAt(index)}
        {#if stand.rider && index > 0}{:else if cargo[index]}
            <image href={goodArt(cargo[index])} {x} {y} width={SLOT} height={SLOT}></image>
        {:else}
            <rect
                class="slot"
                x={x + 1}
                y={y + 1}
                width={stand.rider ? holdWidth - 2 * GAP - 6 : SLOT - 2}
                height={stand.rider ? holdHeight - 2 * GAP - 4 : SLOT - 2}
                rx="3"
                style:fill
            ></rect>
        {/if}
    {/each}
    {#if stand.rider}
        {@const { kind } = stand.rider}
        <PieceShape
            {kind}
            {fill}
            y={holdTop + holdHeight / 2 - 2}
            width={Math.min(
                holdWidth - 14,
                ((holdHeight - 8) * SILHOUETTES[kind].width) / SILHOUETTES[kind].height
            )}
        />
    {/if}
    <PieceShape kind={piece.kind} {fill} y={top + pieceHeight / 2} {held} />
    {#if stand.transporters.length > 1}
        <text class="number" x={SILHOUETTES[piece.kind].onBoard / 2 + 6} y={top + pieceHeight + 4}
            >{stand.transporters.length}</text
        >
    {/if}
</g>

<style>
    .hold {
        fill: #1d1713;
    }

    .slot {
        fill-opacity: 0.45;
    }

    .number {
        font: 900 54px/1 var(--rb-cut);
        text-anchor: end;
        fill: #fff;
        stroke: #1d1713;
        stroke-width: 12;
        stroke-linejoin: round;
        paint-order: stroke;
    }
</style>
