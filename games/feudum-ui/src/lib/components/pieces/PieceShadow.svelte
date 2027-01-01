<script lang="ts">
    import type { PieceOutline } from '$lib/model/pieceOutline.js'
    import { ShadowSteps, SoftDrop } from '$lib/utils/pieceShadow.js'

    /** docs/phone-rendering.md, Shadows and depth are shapes. */
    let { outline, size }: { outline: PieceOutline; size: number } = $props()

    let { shape, box, line = 0 } = $derived(outline)
    let unit = $derived(box.width / size)
</script>

<svg
    width={size}
    height={box.height / unit}
    viewBox="0 0 {box.width} {box.height}"
    overflow="visible"
    aria-hidden="true"
    data-soft-shadow
>
    <g
        transform="translate(0 {SoftDrop * unit})"
        fill="none"
        stroke="var(--feudum-halo)"
        stroke-linejoin="round"
    >
        <path
            d={shape}
            stroke="none"
            fill="var(--feudum-halo)"
            fill-opacity={ShadowSteps[0].opacity}
        ></path>
        {#each ShadowSteps as { reach, opacity } (reach)}
            <path d={shape} stroke-width={line + 2 * reach * unit} stroke-opacity={opacity}></path>
        {/each}
    </g>
</svg>
