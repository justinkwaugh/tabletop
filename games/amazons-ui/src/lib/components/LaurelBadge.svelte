<script lang="ts">
    import { laurelBadge } from '$lib/board/ornaments.js'

    // The board's laurel circlet, off the board and seen from straight above: worn round the
    // portrait of the player whose turn it is.
    const layers = laurelBadge()
</script>

<svg viewBox="-26 -26 52 52" width="100%" height="100%" aria-hidden="true">
    <g class="ornament">
        {#each layers as layer, index (index)}
            <path
                d={layer.d}
                class={layer.kind}
                fill-rule={layer.rule ?? 'evenodd'}
                transform={layer.dx === undefined
                    ? undefined
                    : `translate(${layer.dx} ${layer.dy})`}
            ></path>
        {/each}
    </g>
</svg>
