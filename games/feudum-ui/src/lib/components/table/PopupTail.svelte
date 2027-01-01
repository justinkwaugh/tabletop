<script lang="ts">
    import { tailPaths, type PopupTail } from '$lib/model/tailedPopup.js'

    let { tail }: { tail: PopupTail } = $props()

    let paths = $derived(tailPaths(tail))
</script>

<svg class="tail" width="1" height="1" aria-hidden="true" data-popup-tail={tail.edge}>
    <path class="rim" d={paths.outline}></path>
    <path class="mouth" d={paths.mouth}></path>
</svg>

<style>
    .tail {
        position: absolute;
        top: 0;
        left: 0;
        overflow: visible;
        pointer-events: none;
    }

    .rim {
        fill: var(--feudum-surface-raised);
        stroke: var(--feudum-accent);
        stroke-width: 2;
        stroke-linejoin: round;
    }

    .mouth {
        fill: var(--feudum-surface-raised);
    }
</style>
