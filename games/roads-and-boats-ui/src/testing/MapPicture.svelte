<script lang="ts">
    import type { HydratedRoadsAndBoatsGameState } from '@tabletop/roads-and-boats'
    import MapGround from '$lib/components/board/MapGround.svelte'
    import MapRails from '$lib/components/board/MapRails.svelte'
    import { boxOf } from '$lib/map/geometry.js'

    let { gameState, longest }: { gameState: HydratedRoadsAndBoatsGameState; longest: number } =
        $props()

    const land = $derived(gameState.land())
    const box = $derived(
        boxOf(
            land.tiles.map(({ id }) => id),
            2
        )
    )
    const scale = $derived(longest / Math.max(box.width, box.height))
</script>

<svg
    width={box.width * scale}
    height={box.height * scale}
    viewBox="{box.x} {box.y} {box.width} {box.height}"
>
    <MapGround {land} />
    <MapRails {land} rails={gameState.rails} />
</svg>
