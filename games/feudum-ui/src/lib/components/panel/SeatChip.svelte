<script lang="ts">
    import type { SeatPaint } from '$lib/model/seatPaint.js'

    let {
        name,
        paint,
        ring = false,
        ringLabel,
        done = false,
        doneLabel = 'done',
        spoken,
        compact = false,
        shortens = false,
        rim = 'roomy',
        low = false
    }: {
        name: string
        paint: SeatPaint
        ring?: boolean
        ringLabel?: string
        done?: boolean
        doneLabel?: string
        spoken?: string
        compact?: boolean
        shortens?: boolean
        rim?: 'roomy' | 'close' | 'tight'
        low?: boolean
    } = $props()

    const Rims = { roomy: 'gap-1 px-2', close: 'gap-1 px-1.5', tight: 'gap-0.5 px-1' } as const
</script>

<span
    class="inline-flex items-center whitespace-nowrap rounded-full border align-middle text-xs
        {Rims[rim]}
        {low ? '' : 'py-0.5'}
        {shortens ? 'min-w-0' : ''}
        {compact ? 'max-sm:px-1' : ''}
        {ring
        ? 'border-feudum-accent text-feudum-text ring-1 ring-feudum-accent'
        : done
          ? 'border-feudum-frame text-feudum-text-muted'
          : 'border-feudum-frame text-feudum-text'}"
    data-seat-chip={name}
    ><span
        class="inline-block shrink-0 rounded-full {rim === 'tight' ? 'h-2 w-2' : 'h-2.5 w-2.5'}"
        style:background-color={paint.fill}
    ></span><span class="{compact ? 'max-sm:sr-only' : ''} {shortens ? 'min-w-0 truncate' : ''}"
        >{name}</span
    >{#if spoken}<span class="sr-only">{` ${spoken}`}</span>{/if}{#if ring && ringLabel}<span
            class="sr-only">{` ${ringLabel}`}</span
        >{/if}{#if done}<span role="img" aria-label={doneLabel}>✓</span>{/if}</span
>
