<svelte:options namespace="svg" />

<script lang="ts">
    // A faint grid of hexagons, points up like the board's cells, clipped to `clip` and cleared
    // in a soft oval behind the text in the middle. `strength` is the lines' opacity.
    let {
        clip,
        width,
        height,
        spacing,
        tone,
        strength
    }: {
        clip: string
        width: number
        height: number
        spacing: number
        tone: 'grey' | 'red' | 'blue'
        strength: number
    } = $props()

    // Each pattern and clip is named for its own card.
    const uid = $props.id()
    const radius = $derived(spacing / Math.sqrt(3))

    // One tile of the repeat, a cell wide and two rows tall, with every hexagon that crosses it.
    const tile = $derived.by(() => {
        const hexagon = (cx: number, cy: number) =>
            `M${[270, 330, 30, 90, 150, 210]
                .map((degrees) => {
                    const r = (degrees * Math.PI) / 180
                    return `${(cx + radius * Math.cos(r)).toFixed(2)} ${(cy + radius * Math.sin(r)).toFixed(2)}`
                })
                .join(' L')} Z`
        return [
            [0, 0],
            [spacing, 0],
            [spacing / 2, 1.5 * radius],
            [-spacing / 2, 1.5 * radius],
            [1.5 * spacing, 1.5 * radius],
            [0, 3 * radius],
            [spacing, 3 * radius]
        ]
            .map(([x, y]) => hexagon(x, y))
            .join(' ')
    })
</script>

<defs>
    <pattern id="pattern-{uid}" patternUnits="userSpaceOnUse" width={spacing} height={3 * radius}>
        <path d={tile} class="lines {tone}" stroke-opacity={strength}></path>
    </pattern>
    <clipPath id="clip-{uid}"><path d={clip}></path></clipPath>
    <radialGradient id="clear-{uid}">
        <stop offset="0" stop-color="var(--hex-panel)" stop-opacity="1"></stop>
        <stop offset="0.6" stop-color="var(--hex-panel)" stop-opacity="0.85"></stop>
        <stop offset="1" stop-color="var(--hex-panel)" stop-opacity="0"></stop>
    </radialGradient>
</defs>
<g clip-path="url(#clip-{uid})">
    <rect x="0" y="0" {width} {height} fill="url(#pattern-{uid})"></rect>
    <ellipse
        cx={width / 2}
        cy={height / 2}
        rx={width * 0.32}
        ry={height * 0.62}
        fill="url(#clear-{uid})"
    ></ellipse>
</g>

<style>
    .lines {
        fill: none;
        stroke-width: 1;
    }

    .lines.grey {
        stroke: rgb(40 36 28);
    }

    .lines.red {
        stroke: var(--hex-red);
    }

    .lines.blue {
        stroke: var(--hex-blue);
    }
</style>
