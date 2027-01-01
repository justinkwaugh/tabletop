<script lang="ts">
    import { SackPath } from '$lib/utils/pieceShapes.js'

    let { size }: { size: number } = $props()
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path
        d={SackPath}
        fill="var(--feudum-wood-piece)"
        stroke="var(--feudum-wood-dark)"
        stroke-width="1.2"
    ></path>
</svg>
