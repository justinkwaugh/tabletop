<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { certificateIds, certificateOf } from '$lib/utils/certificate.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    // One share of a railroad, drawn after the bank-note certificates of the 1860s to the 1880s: a
    // lathe-pattern border in the railroad's colour with four corner rosettes, the company's name
    // in shaded capitals on an arc, an oval vignette of a 4-4-0 locomotive over engraved hatching,
    // the share's number, the year the company took its name and a red seal. Decorative: the
    // auction's band already names the railroad. Faint strokes carry their alpha in stroke-opacity
    // or fill-opacity, never a group's opacity, and nothing is filtered.
    let { railroadId }: { railroadId: RailroadId } = $props()

    const instance = $props.id()

    const certificate = $derived(certificateOf(railroadId))
    const ids = $derived(certificateIds(instance))
    const colour = $derived(RAILROAD_STYLE[railroadId].fill)
    const ink = $derived(`color-mix(in srgb, ${colour} 70%, var(--pr-ink))`)
    const paper = 'var(--pr-card)'
    const seal = 'var(--pr-stamp)'
    const two = $derived(certificate.lines.length === 2)

    const ROSETTES = [
        [26, 26],
        [274, 26],
        [26, 174],
        [274, 174]
    ]
    const ROSETTE_RADIUS = 20
    const PETALS = Array.from({ length: 18 }, (_, index) => index * 10)

    // Each driving wheel's spokes, through its centre at four angles.
    const SPOKES = [61, 79].flatMap((x) =>
        [0, 45, 90, 135].map((angle) => {
            const dx = 6 * Math.cos((angle * Math.PI) / 180)
            const dy = 6 * Math.sin((angle * Math.PI) / 180)
            return { x1: x - dx, y1: 45.5 - dy, x2: x + dx, y2: 45.5 + dy }
        })
    )
    const WHEELS = [
        { cx: 61, cy: 45.5, r: 6.4 },
        { cx: 79, cy: 45.5, r: 6.4 },
        { cx: 30, cy: 48.5, r: 3.4 },
        { cx: 40, cy: 48.5, r: 3.4 },
        { cx: 102, cy: 48.5, r: 3.4 },
        { cx: 117, cy: 48.5, r: 3.4 }
    ]
    const SMOKE = [
        { cx: 38, cy: 9, rx: 7, ry: 4 },
        { cx: 50, cy: 6, rx: 9, ry: 4.5 },
        { cx: 66, cy: 5, rx: 11, ry: 4 },
        { cx: 84, cy: 6, rx: 10, ry: 3.4 }
    ]
    // The engraved sky and ground inside the oval: fine lines, heavier towards the ground.
    const HATCH = Array.from({ length: 33 }, (_, index) => ({
        y: index * 2.2,
        width: index > 23 ? 0.7 : 0.35,
        alpha: index > 23 ? 0.55 : 0.12 + index * 0.008
    }))
    const SEAL_POINTS = Array.from({ length: 16 }, (_, index) => ({
        cx: 11 * Math.cos((index * Math.PI) / 8),
        cy: 11 * Math.sin((index * Math.PI) / 8)
    }))
</script>

<svg class="certificate" viewBox="0 0 300 200">
    <defs>
        <pattern id={ids.lathe} width="18" height="9" patternUnits="userSpaceOnUse">
            <rect width="18" height="9" fill={colour}></rect>
            <path
                d="M0 4.5 Q4.5 0 9 4.5 T18 4.5 M0 4.5 Q4.5 9 9 4.5 T18 4.5"
                fill="none"
                stroke={paper}
                stroke-width="0.6"
                stroke-opacity="0.7"
            ></path>
            <path
                d="M0 2 Q9 7 18 2 M0 7 Q9 2 18 7"
                fill="none"
                stroke={paper}
                stroke-width="0.4"
                stroke-opacity="0.5"
            ></path>
        </pattern>
        <clipPath id={ids.oval}><ellipse cx="150" cy="108" rx="56" ry="29"></ellipse></clipPath>
        <path id={ids.arc} d={two ? 'M 50 50 Q 150 6 250 50' : 'M 52 66 Q 150 18 248 66'}></path>
        <path id={ids.under} d="M 84 63 Q 150 50 216 63"></path>
    </defs>

    <rect width="300" height="200" rx="3" fill="url(#{ids.lathe})"></rect>
    <rect x="11" y="11" width="278" height="178" fill={paper} stroke={ink} stroke-width="1"></rect>
    <rect x="15" y="15" width="270" height="170" fill="none" stroke={ink} stroke-width="0.5"></rect>

    {#each ROSETTES as [cx, cy] (`${cx} ${cy}`)}
        <g transform="translate({cx} {cy})">
            <circle r={ROSETTE_RADIUS} fill={colour}></circle>
            {#each PETALS as angle (angle)}
                <ellipse
                    rx={ROSETTE_RADIUS * 0.92}
                    ry={ROSETTE_RADIUS * 0.34}
                    transform="rotate({angle})"
                    fill="none"
                    stroke={paper}
                    stroke-width="0.45"
                    stroke-opacity="0.75"
                ></ellipse>
            {/each}
            <circle r={ROSETTE_RADIUS * 0.42} fill={paper} stroke={ink} stroke-width="0.6"></circle>
            <text
                class="figure"
                y={ROSETTE_RADIUS * 0.16}
                text-anchor="middle"
                font-size={ROSETTE_RADIUS * 0.42}
                fill={ink}>1</text
            >
        </g>
    {/each}

    <!-- The name in shaded capitals: a heavy ink copy under a paper one set up and to the left,
         one line on the arc or two (a second, flatter arc under the first). -->
    {#each certificate.lines as line, index (line)}
        {@const arc = index === 0 ? ids.arc : ids.under}
        <text
            class="figure"
            font-size={certificate.sizes[index]}
            letter-spacing={certificate.spacings[index]}
            text-anchor="middle"
            transform="translate(0 1)"
        >
            <textPath
                href="#{arc}"
                startOffset="50%"
                fill={ink}
                stroke={ink}
                stroke-width="1.6"
                paint-order="stroke">{line}</textPath
            >
        </text>
        <text
            class="figure"
            font-size={certificate.sizes[index]}
            letter-spacing={certificate.spacings[index]}
            text-anchor="middle"
            transform="translate(-0.8 -0.8)"
        >
            <textPath href="#{arc}" startOffset="50%" fill={paper} stroke={ink} stroke-width="0.5"
                >{line}</textPath
            >
        </text>
    {/each}
    <text
        class="italic"
        x="150"
        y={two ? 74 : 73}
        text-anchor="middle"
        font-size={two ? 9 : 10}
        fill={ink}>{certificate.kind}</text
    >

    <g clip-path="url(#{ids.oval})">
        <rect x="94" y="79" width="112" height="58" fill={paper}></rect>
        <g transform="translate(94 79) scale(.8)">
            {#each HATCH as line (line.y)}
                <line
                    x1="0"
                    x2="140"
                    y1={line.y}
                    y2={line.y}
                    stroke={ink}
                    stroke-width={line.width}
                    stroke-opacity={line.alpha}
                ></line>
            {/each}
        </g>
        <!-- A 4-4-0 locomotive and its tender, side view. -->
        <g transform="translate(97 85) scale(.78)">
            <g fill={ink}>
                <rect x="4" y="51.4" width="128" height="1.2"></rect>
                <polygon points="9,52 23,41 23,52"></polygon>
                <rect x="22" y="29" width="47" height="13" rx="6.5"></rect>
                <polygon points="30,29 26,15 39,15 35,29"></polygon>
                <rect x="25" y="13" width="15" height="2.6" rx="1"></rect>
                <rect x="45" y="23" width="8" height="7" rx="3.5"></rect>
                <rect x="57" y="25" width="5" height="5" rx="2.5"></rect>
                <rect x="21" y="21" width="8" height="7" rx="1"></rect>
                <polygon points="21,22 17,20 17,29 21,27" fill-opacity="0.55"></polygon>
                <rect x="69" y="17" width="23" height="27"></rect>
                <rect x="66" y="14" width="29" height="3.4" rx="1"></rect>
                <rect x="74" y="21" width="10" height="9" fill={paper}></rect>
                <rect x="96" y="27" width="28" height="17" rx="1.5"></rect>
                <rect x="94" y="25" width="32" height="2.4"></rect>
                <rect x="22" y="42" width="102" height="2.2"></rect>
            </g>
            <g fill={paper} stroke={ink} stroke-width="1.6">
                {#each WHEELS as wheel (`${wheel.cx}`)}
                    <circle cx={wheel.cx} cy={wheel.cy} r={wheel.r}></circle>
                {/each}
            </g>
            <g stroke={ink} stroke-width="0.7">
                {#each SPOKES as spoke, index (index)}
                    <line x1={spoke.x1} y1={spoke.y1} x2={spoke.x2} y2={spoke.y2}></line>
                {/each}
                <line x1="61" y1="45.5" x2="79" y2="45.5" stroke-width="1.6"></line>
            </g>
            <g fill={ink} fill-opacity="0.28">
                {#each SMOKE as puff (puff.cx)}
                    <ellipse cx={puff.cx} cy={puff.cy} rx={puff.rx} ry={puff.ry}></ellipse>
                {/each}
            </g>
        </g>
    </g>
    <ellipse cx="150" cy="108" rx="56" ry="29" fill="none" stroke={ink} stroke-width="0.8"
    ></ellipse>

    <text class="plain" x="62" y="104" text-anchor="middle" font-size="8" fill={ink}>No.</text>
    <text class="figure" x="62" y="118" text-anchor="middle" font-size="13" fill={seal}>1</text>
    <text
        class="plain"
        x="238"
        y="104"
        text-anchor="middle"
        font-size="8"
        fill={ink}
        letter-spacing="0.6">ONE</text
    >
    <text
        class="figure"
        x="238"
        y="118"
        text-anchor="middle"
        font-size="12"
        fill={ink}
        letter-spacing="0.6">SHARE</text
    >
    <line
        x1="58"
        y1="152"
        x2="242"
        y2="152"
        stroke={ink}
        stroke-width="0.4"
        stroke-dasharray="1 1.6"
    ></line>
    <text
        class="italic"
        x="150"
        y="148"
        text-anchor="middle"
        font-size="8.5"
        fill={ink}
        fill-opacity="0.8">Capital Stock</text
    >
    <text
        class="plain"
        x="150"
        y="168"
        text-anchor="middle"
        font-size="7.5"
        letter-spacing="1.4"
        fill={ink}>{certificate.incorporated}</text
    >
    <g transform="translate(236 160)">
        <circle r="11" fill={seal}></circle>
        {#each SEAL_POINTS as point, index (index)}
            <circle r="2.4" cx={point.cx} cy={point.cy} fill={seal}></circle>
        {/each}
        <circle r="7.5" fill="none" stroke={paper} stroke-width="0.5" stroke-opacity="0.8"></circle>
    </g>
</svg>

<style>
    .certificate {
        display: block;
        width: 100%;
        height: 100%;
    }

    /* Alegreya Bold for the name and the figures, Libre Baskerville for the small print. */
    .figure {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-weight: 700;
    }

    .plain {
        font-family: 'Prairie Baskerville', Georgia, serif;
    }

    .italic {
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-style: italic;
    }
</style>
