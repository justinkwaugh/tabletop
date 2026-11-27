<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'
    import Magnifier from '$lib/components/Magnifier.svelte'
    import { cardImage } from '$lib/images/cardImages.js'
    import { bannerPreview } from '$lib/model/bannerPreview.js'
    import type { TakePrizeOption } from '$lib/model/conspiracyTake.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // R-5.1.4.IV — whom the take is from, and what they hold: each relic and banner as a named
    // picture tile of one size, a relic's card art with its magnifier, a banner's tile on the side it
    // lies. With two or more players to take from, their chips sit on the line, the ringed one's
    // tiles shown; with one, the line names them. Nothing is chosen at first; a tap rings a tile.
    let {
        targets,
        target,
        prizes,
        prizeIndex,
        ontarget,
        onprize
    }: {
        targets: string[]
        /** The ringed player, whose prizes are the tiles. */
        target: string | undefined
        prizes: TakePrizeOption[]
        prizeIndex: number | undefined
        ontarget: (targetPlayerId: string) => void
        onprize: (prizeIndex: number) => void
    } = $props()

    let gameSession = getGameSession()
    let busy = $derived(gameSession.busy)

    function imageOf(option: TakePrizeOption): string | undefined {
        return option.prize.kind === 'relic'
            ? cardImage(option.prize.cardId)
            : bannerPreview(gameSession.gameState, option.prize.banner).imageSrc
    }
</script>

<div class="flex flex-col gap-1.5" data-conspiracy-take>
    <div class="flex flex-wrap items-center gap-1.5 text-sm" data-take-from>
        <span>Take from</span>
        {#if targets.length > 1}
            {#each targets as id (id)}
                <button
                    type="button"
                    class="rounded p-0.5 max-sm:min-h-11 {target === id
                        ? 'ring-2 ring-oath-accent'
                        : 'ring-1 ring-transparent hover:ring-oath-accent'}"
                    aria-pressed={target === id}
                    disabled={busy}
                    onclick={() => ontarget(id)}
                >
                    <PlayerName playerId={id} />
                </button>
            {/each}
        {:else if target}
            <PlayerName playerId={target} />
        {/if}
    </div>
    <div class="flex flex-wrap gap-2" data-prize-tiles>
        {#each prizes as option, index (option.label)}
            {@const on = prizeIndex === index}
            <span class="relative inline-flex">
                <button
                    type="button"
                    class="flex w-[84px] flex-col items-center gap-[3px] rounded-md border p-1 disabled:opacity-40 max-sm:w-[78px] {on
                        ? 'border-oath-accent bg-oath-accent-soft ring-1 ring-oath-accent'
                        : 'border-oath-control bg-oath-surface'}"
                    aria-pressed={on}
                    aria-label={option.label}
                    disabled={busy}
                    onclick={() => onprize(index)}
                >
                    <span class="grid size-[74px] place-items-center max-sm:size-[68px]">
                        <img
                            src={imageOf(option)}
                            alt=""
                            class="w-full object-cover {option.prize.kind === 'relic'
                                ? 'h-full rounded-[4px]'
                                : 'h-[37px] rounded-[3px] max-sm:h-[34px]'}"
                        />
                    </span>
                    <span class="text-center text-[11.5px] leading-tight">{option.label}</span>
                </button>
                {#if option.prize.kind === 'relic'}
                    <Magnifier
                        preview={{ cardId: option.prize.cardId, label: option.label }}
                        label={option.label}
                        size="medium"
                    />
                {/if}
            </span>
        {/each}
    </div>
</div>
