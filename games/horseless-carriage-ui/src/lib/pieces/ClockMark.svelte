<script lang="ts">
    let { size = 18 }: { size?: number } = $props()
</script>

<svg viewBox="0 0 20 22" width={size} height={size * 1.1} aria-hidden="true">
    <path class="card" d="M6 1.2h8.4l-.6 5H5.4z"></path>
    <rect x="1.5" y="5" width="17" height="15.5" rx="2.5"></rect>
    <circle cx="10" cy="12.8" r="5.4"></circle>
    <path class="hand" d="M10.2 9.6v3.6l-2 1.5"></path>
</svg>

<style>
    svg {
        display: inline-block;
        flex: none;
        vertical-align: -0.2em;
    }

    rect {
        fill: currentColor;
    }

    circle,
    .card {
        fill: var(--clock-face, var(--hc-cream));
    }

    .card {
        stroke: currentColor;
        stroke-width: 1.6;
    }

    .hand {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.7;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
</style>
