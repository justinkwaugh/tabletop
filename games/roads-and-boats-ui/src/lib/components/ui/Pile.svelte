<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { Good } from '@tabletop/roads-and-boats'
    import { goodName } from '$lib/words/goodWords.js'
    import GoodTile from './GoodTile.svelte'

    let {
        good,
        count = 1,
        size = 44,
        verb,
        can = true,
        flat = false,
        tag,
        onpress,
        onhold
    }: {
        good: Good
        count?: number
        size?: number
        verb: string
        can?: boolean
        flat?: boolean
        tag?: string
        onpress: () => void
        onhold?: () => void
    } = $props()

    const HOLD = 420
    let timer: ReturnType<typeof setTimeout> | undefined
    let isHeld = false

    // A long press takes as many as it can. The click that ends it must not take one more.
    const holds: Attachment<HTMLElement> = (node) => {
        const start = () => {
            isHeld = false
            if (!onhold || !can) return
            timer = setTimeout(() => {
                isHeld = true
                onhold()
            }, HOLD)
        }
        const stop = () => clearTimeout(timer)
        node.addEventListener('pointerdown', start)
        for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
            node.addEventListener(type, stop)
        }
        return () => {
            stop()
            node.removeEventListener('pointerdown', start)
            for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
                node.removeEventListener(type, stop)
            }
        }
    }

    function press() {
        if (isHeld) isHeld = false
        else onpress()
    }
</script>

<button
    type="button"
    class:can
    class:flat
    disabled={!can}
    aria-label="{verb} {goodName(good)}{count > 1 ? `, ${count} here` : ''}"
    onclick={press}
    oncontextmenu={(event) => onhold && event.preventDefault()}
    {@attach holds}
>
    <GoodTile {good} {count} {size} {flat} />
    {#if tag}<span class="tag">{tag}</span>{/if}
</button>

<style>
    button {
        position: relative;
        display: block;
        flex: none;
        border-radius: 4px;
        touch-action: manipulation;
        user-select: none;
        -webkit-touch-callout: none;
    }

    /* A finger may miss the tile by this much. */
    button::before {
        content: '';
        position: absolute;
        inset: -5px;
    }

    .can {
        outline: 3px solid #fff;
    }

    .can::after {
        content: '';
        position: absolute;
        inset: -4.5px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 7px;
        pointer-events: none;
    }

    .can.flat {
        outline-width: 2px;
        outline-offset: -4px;
    }

    .can.flat::after {
        display: none;
    }

    button:disabled {
        opacity: 0.62;
    }

    button:focus-visible {
        outline: 4px solid #fff;
        outline-offset: 2px;
    }

    .tag {
        position: absolute;
        top: -9px;
        left: -7px;
        padding: 0 4px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
        font: 900 16px/19px var(--rb-cut);
        background: var(--rb-paper);
    }
</style>
