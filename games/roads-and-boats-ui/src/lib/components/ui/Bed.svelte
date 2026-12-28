<script lang="ts">
    import type { Snippet } from 'svelte'
    import { capacityOf, plain, type Good, type Transporter } from '@tabletop/roads-and-boats'
    import { byWorth } from '$lib/model/worth.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import GoodTile from './GoodTile.svelte'
    import Pile from './Pile.svelte'

    let {
        transporter,
        slot = 44,
        flat = false,
        verb = 'Unload',
        can,
        onpress,
        onhold,
        passenger
    }: {
        transporter: Transporter
        slot?: number
        flat?: boolean
        verb?: string
        can?: (good: Good) => boolean
        onpress?: (good: Good) => void
        onhold?: (good: Good) => void
        passenger?: Snippet
    } = $props()

    const session = getGameSession()

    const room = $derived(capacityOf(transporter))
    const across = $derived(
        room === 8 || (room === 4 && flat) ? 4 : room % 2 === 0 && room < 6 ? 2 : 3
    )
    const load = $derived(
        byWorth(plain(transporter.cargo)).flatMap(({ good, count }) =>
            Array.from({ length: count }, () => good)
        )
    )
</script>

<div
    class="bed"
    style:--fill={session.colorOf(transporter.playerId)}
    style:--slot="{slot}px"
    style:grid-template-columns="repeat({across}, {slot}px)"
>
    {#if passenger}<div class="passenger" style:grid-column="1 / -1">{@render passenger()}</div>
    {:else}
        {#each { length: Math.max(room, load.length) } as _, index (index)}
            {@const good = load[index]}
            <span class="slot">
                {#if good !== undefined}
                    {#if onpress}
                        <Pile
                            {good}
                            {verb}
                            size={slot}
                            flat
                            can={can?.(good) ?? true}
                            onpress={() => onpress(good)}
                            onhold={onhold && (() => onhold(good))}
                        />
                    {:else}<GoodTile {good} size={slot} flat />{/if}
                {/if}
            </span>
        {/each}
    {/if}
</div>

<style>
    .bed {
        --deep: clamp(1.5px, calc(var(--slot) * 0.09), 4px);
        display: grid;
        flex: none;
        gap: clamp(2px, calc(var(--slot) * 0.07), 3px);
        width: max-content;
        padding: clamp(2px, calc(var(--slot) * 0.11), 5px);
        border: clamp(1.5px, calc(var(--slot) * 0.06), 2.5px) solid var(--rb-ink);
        border-radius: 5px;
        background: var(--fill);
        box-shadow:
            var(--deep) var(--deep) 0 -1px color-mix(in srgb, var(--fill) 58%, var(--rb-ink)),
            var(--deep) var(--deep) 0 1px var(--rb-ink);
    }

    .slot {
        display: grid;
        width: var(--slot);
        height: var(--slot);
        border-radius: 3px;
        background: color-mix(in srgb, var(--fill) 44%, var(--rb-ink));
    }

    .passenger {
        display: grid;
        place-items: center;
        min-height: var(--slot);
        border-radius: 3px;
        background: color-mix(in srgb, var(--fill) 44%, var(--rb-ink));
    }
</style>
