<script lang="ts">
    import type { BuildingType, Saint, StorageSize } from '@tabletop/antiquity'
    import { SQUARE, pieceSize } from '$lib/city/pieceShape.js'
    import BuildingPiece from './BuildingPiece.svelte'

    let {
        type,
        square = 12,
        tallest = Infinity,
        widest = Infinity,
        size,
        house,
        saint
    }: {
        type: BuildingType
        square?: number
        tallest?: number
        widest?: number
        size?: StorageSize
        house?: number
        saint?: Saint
    } = $props()

    const shape = $derived(pieceSize({ type, turn: 0, size: size ?? { width: 2, height: 1 } }))
    const side = $derived(
        Math.min(square, Math.floor(tallest / shape.height), Math.floor(widest / shape.width))
    )
</script>

<svg
    class="icon"
    width={shape.width * side}
    height={shape.height * side}
    viewBox="0 0 {shape.width * SQUARE} {shape.height * SQUARE}"
    aria-hidden="true"
>
    <BuildingPiece {type} size={size ?? { width: 2, height: 1 }} {house} {saint} />
</svg>

<style>
    .icon {
        display: block;
        flex: none;
    }
</style>
