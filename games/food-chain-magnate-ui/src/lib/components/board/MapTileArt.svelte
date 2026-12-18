<svelte:options namespace="svg" />

<script lang="ts">
    import { houseLabel, type Rotation } from '@tabletop/food-chain-magnate'
    import { boxOf } from '$lib/utils/geometry.js'
    import { parkArtCorners, tileGround } from '$lib/utils/mapTiles.js'
    import HousePiece from './HousePiece.svelte'
    import MapGround from './MapGround.svelte'

    // One map tile as it is printed, turned as asked, with its top left corner at the origin.
    let { tileId, rotation }: { tileId: number; rotation: Rotation } = $props()

    const tile = $derived(tileGround(tileId, rotation))
</script>

<MapGround ground={tile.ground} parkArt={parkArtCorners(tile.ground.parks)} />
{#each tile.houses as house (house.house)}
    <HousePiece
        box={boxOf(house.cells)}
        garden={house.gardenCells.length > 0 ? boxOf(house.gardenCells) : undefined}
        apartment={house.apartment}
        label={houseLabel(house.house)}
    />
{/each}
