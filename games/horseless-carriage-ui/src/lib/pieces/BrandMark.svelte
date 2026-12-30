<script lang="ts">
    import BrandPiece from './BrandPiece.svelte'

    // The piece of a player's company beside text.
    let { playerId, size = 20, line }: { playerId: string; size?: number; line?: number } = $props()
</script>

<svg viewBox="-63 -63 126 126" width={size} height={size} aria-hidden="true">
    <BrandPiece {playerId} size={100} {line} />
</svg>

<style>
    svg {
        flex: none;
    }
</style>
