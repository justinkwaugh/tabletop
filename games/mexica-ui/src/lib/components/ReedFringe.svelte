<script lang="ts">
    // The stakes a garden plot is fenced with, showing under its near edge.
    const uid = $props.id()
    const id = `mx-reeds-${uid}`
    // Each stake's length and shade, over one repeat of the fence.
    const STAKES = [10, 12, 9.5, 11, 12, 10, 11.5, 9, 12, 10.5, 11, 9.5].map((length, index) => ({
        length,
        x: index * 7,
        fill: [0, 3, 4, 7, 10].includes(index) ? '#6e5430' : '#80633a'
    }))
</script>

<svg width="100%" height="12" aria-hidden="true">
    <defs>
        <pattern {id} width="84" height="12" patternUnits="userSpaceOnUse">
            {#each STAKES as { x, length, fill } (x)}
                <rect {x} y="-3" width="5.2" height={length + 3} rx="1.8" {fill}></rect>
            {/each}
        </pattern>
    </defs>
    <rect width="100%" height="12" fill="url(#{id})"></rect>
</svg>

<style>
    svg {
        display: block;
    }
</style>
