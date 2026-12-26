<script lang="ts">
    import type { Color } from '@tabletop/common'
    import { lineColors, transitOf } from '$lib/board/palette.js'

    // What runs on a player's lines, in white on their colour: a streetcar, or a bicycle.
    let { color, width = 26 }: { color: Color; width?: number } = $props()

    const dark = $derived(lineColors(color).dark)
</script>

<svg {width} height={(width * 16) / 26} viewBox="0 0 26 16" aria-hidden="true">
    {#if transitOf(color) === 'bike'}
        <g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="6.5" cy="10.4" r="4.4" stroke-width="1.6"></circle>
            <circle cx="19.5" cy="10.4" r="4.4" stroke-width="1.6"></circle>
            <path
                d="M6.5 10.4 L10 4 L17.6 4 L12.6 10.4 Z M12.6 10.4 L9.2 2.4 M7.6 2.2 H10.8 M19.5 10.4 L17 1.6 H19.8"
                stroke-width="1.5"
            ></path>
        </g>
    {:else}
        <path d="M9 4 L15 0.8" stroke="#fff" stroke-width="1.2" stroke-linecap="round"></path>
        <rect x="1" y="4" width="24" height="10" rx="2.5" fill="#fff"></rect>
        <rect x="3.5" y="6" width="4" height="3.4" rx="0.6" fill={dark}></rect>
        <rect x="9.2" y="6" width="4" height="3.4" rx="0.6" fill={dark}></rect>
        <rect x="14.9" y="6" width="4" height="3.4" rx="0.6" fill={dark}></rect>
        <rect x="20.6" y="6" width="2.6" height="6" rx="0.6" fill={dark}></rect>
        <circle cx="6.5" cy="14.4" r="1.4" fill={dark}></circle>
        <circle cx="19.5" cy="14.4" r="1.4" fill={dark}></circle>
    {/if}
</svg>

<style>
    svg {
        flex-shrink: 0;
        filter: drop-shadow(0 1px 0 rgb(0 0 0 / 0.25));
    }
</style>
