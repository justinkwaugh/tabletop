<script lang="ts">
    import type { BoardChip } from '$lib/model/boardOffer.js'
    import { ChipHeight, ChipPixels } from '$lib/model/chipSize.js'
    import { chipLayout } from '$lib/model/spaceChips.js'
    import HaulPill from './HaulPill.svelte'

    let { chip }: { chip: BoardChip } = $props()

    const Rim = 2
    let width = $derived(chipLayout(chip).innerWidth + 2 * Rim)
    const height = ChipHeight + 2 * Rim
    const px = ChipPixels.desk / ChipHeight
</script>

<svg
    width={width * px}
    height={height * px}
    viewBox="{-width / 2} {-height / 2} {width} {height}"
    role="img"
    aria-label="Each farm: {chip.label}"
>
    <HaulPill {chip} tells />
</svg>
