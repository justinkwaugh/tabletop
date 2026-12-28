<script lang="ts">
    import { Good, countIn } from '@tabletop/roads-and-boats'
    import type { Standing } from '$lib/map/arrangement.js'
    import { looseArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { standLayout } from '$lib/pieces/standLayout.js'
    import PieceShape from './PieceShape.svelte'

    let { stand, held = false }: { stand: Standing; held?: boolean } = $props()

    const session = getGameSession()

    const piece = $derived(stand.transporters[0])
    const geese = $derived(countIn(piece.flock ?? [], Good.Goose))
    const fill = $derived(session.colorOf(piece.playerId))
    const { width, height, pieceX, pieceY, carried, behind, deck } = $derived(
        standLayout(piece, stand.transporters.length)
    )
</script>

<g transform="translate({stand.at.x.toFixed(1)} {stand.at.y.toFixed(1)}) scale({stand.scale})">
    {#if stand.aloft}<ellipse class="shadow" cx="0" cy="92" rx="56" ry="17"></ellipse>{/if}
    {#each { length: Math.min(geese, 3) } as _, index (index)}
        <image
            href={looseArt(Good.Goose)}
            x={-width / 2 - 40 - index * 24}
            y={-8 + index * 20}
            width="50"
            height="50"
        ></image>
    {/each}
    {#if geese > 1}
        <text class="load" x={-width / 2 + 14} y="54">{geese}</text>
    {/if}
    {#each behind as { x, y } (x)}
        <PieceShape kind={piece.kind} {fill} {x} {y} />
    {/each}
    <PieceShape kind={piece.kind} {fill} x={pieceX} y={pieceY} {held} />
    {#if stand.rider}
        <PieceShape kind={stand.rider.kind} {fill} x={deck.x} y={deck.y} width={64} />
    {/if}
    {#each carried as { good, x, y, size }, index (index)}
        <image href={looseArt(good)} x={x - size / 2} y={y - size / 2} width={size} height={size}
        ></image>
    {/each}
    {#each carried as { count, x, y, size }, index (index)}
        {#if count > 1}
            <text class="load" x={x + size * 0.46} y={y + size * 0.46}>{count}</text>
        {/if}
    {/each}
    {#if stand.transporters.length > 1}
        <text class="number" x={width / 2 + 4} y={height / 2 + 6}>{stand.transporters.length}</text>
    {/if}
</g>

<style>
    text {
        text-anchor: end;
        fill: #fff;
        stroke: #1d1713;
        stroke-linejoin: round;
        paint-order: stroke;
    }

    .shadow {
        fill: #1d1713;
        opacity: 0.34;
    }

    .load {
        font: 900 38px/1 var(--rb-cut);
        stroke-width: 10;
    }

    .number {
        font: 900 54px/1 var(--rb-cut);
        stroke-width: 13;
    }
</style>
