<script lang="ts">
    import type { Tally } from '$lib/utils/scoreSheet.js'
    import { GateSize, markGroups, marksText, type MarkGroup } from '$lib/utils/tally.js'

    // Sticks and potatoes as chalked on a Jass slate: a stroke for a stick, the fifth across the
    // other four, a ring for a potato, and a ring struck through where a stick cancels it.
    let { tally, title = marksText(tally) }: { tally: Tally; title?: string } = $props()

    const Slot = 10
    const Height = 20
    // No two strokes of a hand are alike: how far each leans, and how far it sits off the line.
    const Leans = [1.1, 0.3, 1.5, 0.7, 1.2, 0.5, 0.9]
    const Offsets = [0, 0.7, -0.5, 0.4, -0.8, 0.2, -0.3]

    const groups = $derived(markGroups(tally))

    function isGate({ mark, count }: MarkGroup): boolean {
        return mark === 'stick' && count === GateSize
    }

    function upright(group: MarkGroup): number {
        return isGate(group) ? GateSize - 1 : group.count
    }

    function stroke(x: number, at: number): string {
        const lean = Leans[at % Leans.length] ?? 0
        const offset = Offsets[at % Offsets.length] ?? 0
        return `M${x - lean} ${2 + offset}Q${x + lean * 0.8} 10 ${x + lean} ${18 + offset}`
    }
</script>

<span class="marks" {title} role="img" aria-label={marksText(tally)}>
    {#each groups as group, at (at)}
        {@const marks = upright(group)}
        <svg viewBox="0 0 {marks * Slot} {Height}" style:--slots={marks} aria-hidden="true">
            {#each { length: marks }, index (index)}
                {@const x = index * Slot + Slot / 2}
                {@const hand = at * 2 + index}
                {#if group.mark !== 'stick'}
                    <ellipse
                        cx={x}
                        cy={10 + (Offsets[hand % Offsets.length] ?? 0)}
                        rx="3.7"
                        ry="4.6"
                        transform="rotate({(Leans[hand % Leans.length] ?? 0) * 14} {x} 10)"
                    ></ellipse>
                {/if}
                {#if group.mark !== 'potato'}
                    <path d={stroke(x, hand)}></path>
                {/if}
            {/each}
            {#if isGate(group)}
                <path d="M0.5 11.6Q{(marks * Slot) / 2} 9.2 {marks * Slot - 0.5} 9.8"></path>
            {/if}
        </svg>
    {/each}
</span>

<style>
    .marks {
        display: inline-flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
        gap: 0.25em 0.4em;
        vertical-align: middle;
    }

    svg {
        display: block;
        width: calc(var(--slots) * 0.5em);
        height: 1em;
        overflow: visible;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.9;
        stroke-linecap: round;
    }
</style>
