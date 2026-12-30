<script lang="ts">
    import type { Brand } from '@tabletop/horseless-carriage'
    import { POSTER_PRINTS, PRINT_SIZE } from './posterPrints.js'

    // The pattern of a company's poster, a shade darker than its color.
    let { brand, color }: { brand: Brand; color: string } = $props()
    const { d, line } = $derived(POSTER_PRINTS[brand])
</script>

<svg
    viewBox="0 0 {PRINT_SIZE.width} {PRINT_SIZE.height}"
    preserveAspectRatio="xMaxYMid slice"
    style:--shade="color-mix(in srgb, {color} 85%, var(--hc-ink))"
    aria-hidden="true"
>
    <path {d} class:lines={line !== undefined} stroke-width={line}></path>
</svg>

<style>
    svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
    }

    path {
        fill: var(--shade);
    }

    .lines {
        fill: none;
        stroke: var(--shade);
    }
</style>
