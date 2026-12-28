<script lang="ts">
    import type { Span } from '$lib/map/ways.js'

    let { span }: { span: Span } = $props()

    const half = $derived(span.length / 2)
    const planks = $derived(Math.floor((span.length - 8) / 12))
</script>

<g
    transform="translate({span.middle.x.toFixed(1)} {span.middle.y.toFixed(
        1
    )}) rotate({span.angle})"
>
    <rect class="dark" x={-half} y="-27" width={span.length} height="54"></rect>
    <rect class="wood" x={-half + 4} y="-23" width={span.length - 8} height="46"></rect>
    {#each { length: planks } as _, index (index)}
        <rect class="gap" x={-half + 14 + index * 12} y="-23" width="2.6" height="46"></rect>
    {/each}
    <rect class="rail" x={-half - 5} y="-32" width={span.length + 10} height="9"></rect>
    <rect class="rail" x={-half - 5} y="23" width={span.length + 10} height="9"></rect>
</g>

<style>
    .dark {
        fill: #1d1713;
    }

    .wood {
        fill: #a9713c;
    }

    .gap {
        fill: #4f2d12;
    }

    .rail {
        fill: #5d3617;
        stroke: #1d1713;
        stroke-width: 2.5;
    }
</style>
