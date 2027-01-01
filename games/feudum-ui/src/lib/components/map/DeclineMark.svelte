<script lang="ts">
    import { DeclinePress } from '$lib/model/chipPairs.js'
    import type { PressReach } from '$lib/model/chipPress.js'
    import { PlainSizes, type ChipSize } from '$lib/model/chipSize.js'
    import DeclineFace from './DeclineFace.svelte'

    let {
        x = 0,
        y = 0,
        label,
        name = `Turn down ${label}`,
        mirrored = false,
        size = PlainSizes.pressed,
        reach,
        right,
        press
    }: {
        x?: number
        y?: number
        label: string
        /** Where the cross is an answer in its own right (R-3.14.1). */
        name?: string
        mirrored?: boolean
        size?: ChipSize
        reach?: PressReach
        right?: number
        press: () => void
    } = $props()

    /** A prop's own default is read once, and the board's scale changes its size. */
    let area = $derived({
        ...(reach ?? { up: size.press, down: size.press }),
        right: right ?? DeclinePress.after * size.unit
    })

    function onKey(event: KeyboardEvent) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            press()
        }
    }
</script>

<g transform="translate({x} {y}) scale({size.unit})" data-decline={label}>
    <DeclineFace />
    <rect
        x={mirrored ? -area.right / size.unit : -DeclinePress.before}
        y={-area.up / size.unit}
        width={DeclinePress.before + area.right / size.unit}
        height={(area.up + area.down) / size.unit}
        fill="transparent"
        role="button"
        tabindex="0"
        aria-label={name}
        pointer-events="all"
        cursor="pointer"
        onclick={press}
        onkeydown={onKey}
    ></rect>
</g>
