<script lang="ts">
    import { TAG, type Tag } from './tags.js'

    // What each unfinished piece of the plan still waits for.
    let { tags, scale }: { tags: readonly Tag[]; scale: number } = $props()
</script>

{#each tags as { id, text, x, y, width, height } (id)}
    <g class="tag" data-tag={id}>
        <rect {x} {y} {width} {height} rx={4 / scale} stroke-width={2 / scale}></rect>
        <text x={x + width / 2} y={y + height * 0.69} font-size={TAG.font / scale}>{text}</text>
    </g>
{/each}

<style>
    .tag {
        pointer-events: none;
    }

    rect {
        fill: var(--hc-waits);
        stroke: var(--hc-ink);
    }

    text {
        font-family: var(--hc-body);
        text-anchor: middle;
        fill: var(--hc-ink);
    }
</style>
