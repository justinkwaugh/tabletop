<script lang="ts">
    import { PICTOGRAMS, type Pictogram, type PictogramName } from '$lib/utils/pictograms.js'

    // `size` is the longer side in pixels; `plate` is what shows through where a part is cut out.
    let {
        name,
        size = 20,
        plate = 'transparent'
    }: { name: PictogramName; size?: number; plate?: string } = $props()

    const pictogram: Pictogram = $derived(PICTOGRAMS[name])
    const width = $derived(size * Math.min(1, 100 / pictogram.height))
</script>

<svg
    viewBox="0 0 100 {pictogram.height}"
    {width}
    height={(width * pictogram.height) / 100}
    aria-hidden="true"
>
    {#each pictogram.parts as part, index (index)}
        <path
            d={part.d}
            fill={part.fill === 'ink' ? 'currentColor' : part.fill === 'plate' ? plate : 'none'}
            fill-rule="evenodd"
            stroke={part.stroke ? 'currentColor' : 'none'}
            stroke-width={part.stroke}
        ></path>
    {/each}
</svg>

<style>
    svg {
        display: block;
        flex-shrink: 0;
        overflow: visible;
    }
</style>
