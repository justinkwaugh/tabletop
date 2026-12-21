<!-- The mark on a history step that opens the map as it stood just after it. -->
<svg class="to-map" viewBox="-8 -8 16 16" aria-hidden="true">
    <path d="M0,-6.5 L5.6,-3.25 L5.6,3.25 L0,6.5 L-5.6,3.25 L-5.6,-3.25 Z"></path>
    <circle r="2"></circle>
</svg>

<style>
    .to-map {
        display: inline-block;
        width: 13px;
        height: 13px;
        margin-left: 5px;
        vertical-align: -2px;
        fill: none;
        stroke: color-mix(in srgb, var(--ur-bitumen) 55%, transparent);
        stroke-width: 1.4;
    }
    .to-map circle {
        fill: color-mix(in srgb, var(--ur-bitumen) 55%, transparent);
        stroke: none;
    }
    :global(.mapped:hover) .to-map {
        stroke: var(--ur-bitumen);
    }
</style>
