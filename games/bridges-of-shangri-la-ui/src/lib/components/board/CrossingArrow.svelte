<script lang="ts">
    import { spanCenter, spanHeading, type Span } from '$lib/board/spans.js'

    let { span, reversed, color }: { span: Span; reversed: boolean; color: string } = $props()

    const center = $derived(spanCenter(span))
    const degrees = $derived((spanHeading(span) * 180) / Math.PI + (reversed ? 180 : 0))
</script>

<g class="arrow" transform="translate({center.x} {center.y}) rotate({degrees})">
    <path d="M-30-8H6V-21L32 0 6 21V8H-30z" fill={color}></path>
</g>

<style>
    .arrow {
        pointer-events: none;
    }

    path {
        stroke: #1b1712;
        stroke-width: 3.5;
        stroke-linejoin: round;
    }
</style>
