<script lang="ts">
    let { size = 15 }: { size?: number } = $props()
</script>

<svg viewBox="0 0 16 16" aria-hidden="true" style:width="{size}px" style:height="{size}px">
    <path
        d="M8 1.5v13M2.4 4.75l11.2 6.5M13.6 4.75 2.4 11.25M6.2 2.6 8 4.2l1.8-1.6M6.2 13.4 8 11.8l1.8 1.6M2.3 7.2l2.3-.7-.5-2.4M13.7 8.8l-2.3.7.5 2.4M13.7 7.2l-2.3-.7.5-2.4M2.3 8.8l2.3.7-.5 2.4"
    ></path>
</svg>

<style>
    svg {
        flex-shrink: 0;
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.3;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
</style>
