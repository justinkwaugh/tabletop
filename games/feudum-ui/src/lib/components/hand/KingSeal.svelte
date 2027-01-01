<script lang="ts">
    import { assetUrl, WritBackAsset } from '$lib/art/assetMap.js'
    import { CrownPath } from '$lib/utils/pieceShapes.js'

    /** The shapes say `pointer-events` themselves, as the king's box takes none. */
    let { size }: { size: number } = $props()

    const art = assetUrl(WritBackAsset)
    const uid = $props.id()
    const id = `king-${uid}`

    /** The writ back's frame, in its own pixels. */
    const Frame = { width: 618, height: 1000, x: 321, y: 497, radius: 258 }
    const Across = 120
    const scale = Across / (2 * Frame.radius)
</script>

<svg
    class="block overflow-visible"
    width={size}
    height={(size * 136) / Across}
    viewBox="0 0 {Across} 136"
    aria-hidden="true"
    data-king-art={art ? 'writ-back' : 'drawn'}
>
    <defs>
        <clipPath id="{id}-frame">
            <circle cx="60" cy="60" r="60"></circle>
        </clipPath>
        <path id="{id}-ribbon" d="M 12 102 Q 60 136 108 102"></path>
    </defs>
    {#if art}
        <image
            href={art}
            x={60 - Frame.x * scale}
            y={60 - Frame.y * scale}
            width={Frame.width * scale}
            height={Frame.height * scale}
            clip-path="url(#{id}-frame)"
            preserveAspectRatio="none"
        ></image>
    {:else}
        <circle
            cx="60"
            cy="60"
            r="57"
            fill="var(--feudum-surface-raised)"
            stroke="var(--feudum-print-gold)"
            stroke-width="6"
        ></circle>
        <path
            d={CrownPath}
            transform="translate(30 28) scale(2.5)"
            fill="var(--feudum-print-gold)"
            stroke="var(--feudum-wood-dark)"
            stroke-width="0.6"
        ></path>
    {/if}
    <circle cx="60" cy="60" r="60" fill="transparent" pointer-events="visiblePainted"></circle>
    <path
        d="M 8 98 Q 60 140 112 98"
        fill="none"
        stroke="var(--feudum-print-gold)"
        stroke-width="20"
        stroke-linecap="round"
        pointer-events="visibleStroke"
    ></path>
    <path
        d="M 8 98 Q 60 140 112 98"
        fill="none"
        stroke="var(--feudum-seal)"
        stroke-width="16"
        stroke-linecap="round"
    ></path>
    <text
        font-family="var(--feudum-font-title)"
        font-size="10.5"
        fill="var(--feudum-parchment)"
        text-anchor="middle"
    >
        <textPath href="#{id}-ribbon" startOffset="50%">Long live the king</textPath>
    </text>
</svg>
