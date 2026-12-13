<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { HydratedZimbabweGameState } from '@tabletop/great-zimbabwe'
    import { resourceKey, waterKey } from '$lib/animators/boardChange.js'
    import { resourceArt, tileArt, waterArt } from '$lib/utils/art.js'
    import { MARGIN, SQUARE, TILE, boxOf, squareOrigin } from '$lib/utils/geometry.js'
    import Placed from './Placed.svelte'

    let {
        state: gameState,
        motionOf
    }: {
        state: HydratedZimbabweGameState
        motionOf?: (key: string) => Attachment<SVGGElement>
    } = $props()

    const tiles = $derived(
        gameState.tiles.map((tile) => ({
            id: tile.tileId,
            href: tileArt(tile.tileId),
            x: MARGIN + tile.column * TILE,
            y: MARGIN + tile.row * TILE,
            turn: tile.rotation * 90
        }))
    )

    const waters = $derived(
        gameState.waterTiles.map((tile) => {
            const box = boxOf(tile.cells)
            return { key: waterKey(tile), box, href: waterArt(box.width > box.height) }
        })
    )

    const resources = $derived(
        gameState.resourceTiles.map((tile) => ({
            cell: tile.cell,
            origin: squareOrigin(tile.cell),
            href: resourceArt(tile.resource)
        }))
    )
</script>

{#each tiles as tile (tile.id)}
    <image
        href={tile.href}
        x={tile.x}
        y={tile.y}
        width={TILE}
        height={TILE}
        preserveAspectRatio="none"
        transform="rotate({tile.turn} {tile.x + TILE / 2} {tile.y + TILE / 2})"
    ></image>
{/each}

{#each waters as water (water.key)}
    <Placed
        x={water.box.x + water.box.width / 2}
        y={water.box.y + water.box.height / 2}
        motion={motionOf?.(water.key)}
    >
        <image
            href={water.href}
            x={water.box.x}
            y={water.box.y}
            width={water.box.width}
            height={water.box.height}
            preserveAspectRatio="none"
        ></image>
    </Placed>
{/each}
{#each resources as resource (resource.cell)}
    <Placed
        x={resource.origin.x + SQUARE / 2}
        y={resource.origin.y + SQUARE / 2}
        motion={motionOf?.(resourceKey(resource.cell))}
    >
        <image
            href={resource.href}
            x={resource.origin.x + 3}
            y={resource.origin.y + 3}
            width={SQUARE - 6}
            height={SQUARE - 6}
            preserveAspectRatio="none"
        ></image>
    </Placed>
{/each}
