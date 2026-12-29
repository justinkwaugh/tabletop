<script lang="ts">
    import { cardArt } from '../board/squareCut.js'
    import { CARD_URLS } from '../images/cardUrls.generated.js'

    // A tarot card's face inside an SVG, centred on 0,0 and upright: the Rider-Waite-Smith art,
    // whole on a tall card, its middle on a square one.
    let { cardId, width, height }: { cardId: number; width: number; height: number } = $props()

    const uid = $props.id()
    const corner = $derived(Math.min(width, height) * 0.06)
    const art = $derived(cardArt(cardId, width, height))
</script>

<defs>
    <clipPath id="face-{uid}">
        <rect x={-width / 2} y={-height / 2} {width} {height} rx={corner}></rect>
    </clipPath>
</defs>
<g clip-path="url(#face-{uid})">
    <rect x={-width / 2} y={-height / 2} {width} {height} fill="#f4ecd8"></rect>
    <image
        href={CARD_URLS[cardId]}
        x={art.x}
        y={art.y}
        width={art.width}
        height={art.height}
        preserveAspectRatio="none"
    ></image>
</g>
<rect
    x={-width / 2}
    y={-height / 2}
    {width}
    {height}
    rx={corner}
    fill="none"
    stroke="rgb(0 0 0 / 0.45)"
    stroke-width={Math.min(width, height) * 0.012}
></rect>
