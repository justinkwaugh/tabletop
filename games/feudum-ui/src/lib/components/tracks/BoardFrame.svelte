<script lang="ts">
    import { BoardHeight, BoardWidth } from '$lib/utils/boardGeometry.js'

    const label = "The board's edge"
</script>

<svg
    width={BoardWidth}
    height={BoardHeight}
    viewBox="0 0 {BoardWidth} {BoardHeight}"
    role="img"
    aria-label={label}
>
    <title>{label}</title>
    <rect width={BoardWidth} height={BoardHeight} fill="var(--feudum-board-frame)"></rect>
</svg>
