<script lang="ts" module>
    // A tag on a werk: a planned change (+2, −1, 3 sold) in gold, or a settled fact in grey.
    export type WerkTag = { text: string; grey?: boolean }
</script>

<script lang="ts">
    import type { LocomotiveId } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { locomotiveName } from '$lib/utils/locomotives.js'

    // One seat's werk for a locomotive: a tile in the seat's colour with its units. `ring` marks a
    // werk the plan changes, `lifted` the werk an upgrade moves a unit from, `striped` the werk a
    // chosen development would build.
    let {
        playerId,
        locomotiveId,
        units,
        label,
        tag,
        ring = false,
        lifted = false,
        striped = false
    }: {
        playerId: string
        locomotiveId: LocomotiveId
        units?: number
        label: string
        tag?: WerkTag
        ring?: boolean
        lifted?: boolean
        striped?: boolean
    } = $props()

    const gameSession = getGameSession()
    const paint = $derived(gameSession.seatPaint(playerId))
</script>

<span
    id="lw-works-{playerId}-{locomotiveId}"
    class="werk"
    class:ring
    class:lifted
    class:striped
    style:--seat={paint.fill}
    style:--seat-ink={paint.ink}
    style:--seat-edge={paint.edge ?? 'transparent'}
    role="img"
    aria-label="{gameSession.getPlayerName(playerId)}: {label} at {locomotiveName(locomotiveId)}"
    >{#if units !== undefined}{units}{/if}{#if tag}<span class="tag" class:grey={tag.grey}
            >{tag.text}</span
        >{/if}</span
>

<style>
    .werk {
        position: relative;
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: var(--lw-werk-width);
        height: var(--lw-werk-height);
        border-radius: 3px;
        background: var(--seat);
        box-shadow:
            inset 0 0 0 1.5px var(--seat-edge),
            0 2px 0 var(--lw-werk-drop);
        color: var(--seat-ink);
        font-family: var(--lw-figures);
        font-size: var(--lw-werk-font);
        font-weight: 700;
        line-height: 1;
        font-variant-numeric: tabular-nums;
    }

    .ring {
        box-shadow:
            inset 0 0 0 1.5px var(--seat-edge),
            0 0 0 2px var(--lw-card),
            0 0 0 4px var(--lw-gold);
    }

    .lifted {
        box-shadow:
            inset 0 0 0 1.5px var(--seat-edge),
            0 0 0 2px var(--lw-card),
            0 0 0 4px var(--lw-gold),
            0 0 0 8px var(--lw-gold-fill);
    }

    .striped {
        background: repeating-linear-gradient(45deg, var(--seat) 0 5px, var(--lw-stripe) 5px 10px);
        box-shadow:
            inset 0 0 0 1.5px var(--seat-edge),
            0 0 0 2px var(--lw-card),
            0 0 0 4px var(--lw-gold);
    }

    .tag {
        position: absolute;
        top: -8px;
        right: -10px;
        z-index: 2;
        height: 15px;
        padding: 0 4px;
        border-radius: 8px;
        background: var(--lw-gold);
        color: var(--lw-on-gold);
        font-family: var(--lw-figures);
        font-size: 10px;
        line-height: 15px;
        white-space: nowrap;
    }

    .tag.grey {
        background: var(--lw-tag-grey);
        color: var(--lw-on-ink);
    }
</style>
