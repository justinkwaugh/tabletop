<script lang="ts">
    import { Terrain, type LandType } from '@tabletop/ur-1830-bc'
    import { TerrainMark } from '$lib/utils/palette.js'

    let { type, x, y, size }: { type: LandType; x: number; y: number; size: number } = $props()

    const SYMBOL: Record<LandType, string> = {
        [Terrain.Hills]: 'ur-hills',
        [Terrain.Forest]: 'ur-palm',
        [Terrain.Savannah]: 'ur-grass',
        [Terrain.Desert]: 'ur-sand'
    }

    // The board's terrain marks, darkened for a small tile.
    const STRONG: Record<LandType, string> = {
        [Terrain.Hills]: '#7d4a38',
        [Terrain.Forest]: '#36502a',
        [Terrain.Savannah]: '#66702f',
        [Terrain.Desert]: '#9a7d3e'
    }
</script>

<use
    href="#{SYMBOL[type]}"
    x={x - size / 2}
    y={y - size / 2}
    width={size}
    height={size}
    stroke={STRONG[type] ?? TerrainMark[type]}
    fill={STRONG[type] ?? TerrainMark[type]}
></use>
