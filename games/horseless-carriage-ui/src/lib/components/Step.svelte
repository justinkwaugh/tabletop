<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { onDock } from './dock.js'

    // One step of the year: its headline on the wall, and the belt with what there is to choose from.
    let {
        headline,
        short,
        prompt,
        warning = false,
        aside,
        buttons,
        belt
    }: {
        headline: readonly string[]
        short: string
        prompt?: string
        warning?: boolean
        aside?: Snippet
        buttons?: Snippet
        belt?: Snippet
    } = $props()

    const session = getGameSession()
    const isDocked = onDock()

    // Where there is no wall for a headline of several lines, the buttons are at the end of the belt.
    const brief = $derived(session.compact || isDocked)
    const longest = $derived(Math.max(...headline.map(({ length }) => length)))

    let run: HTMLElement | undefined = $state()
    let rolled = $state(0)
    let runWidth = $state(0)
    let loadWidth = $state(0)
    const hasMore = $derived({
        back: rolled > 4,
        on: rolled + runWidth < loadWidth - 4
    })
    function roll(event: WheelEvent) {
        if (!run || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
        run.scrollLeft += event.deltaY
    }
    // A part that a finger takes off the belt is no throw of it, which would swallow the next tap.
    const holdStill: Attachment<HTMLElement> = (node) => {
        const keep = (event: TouchEvent) => {
            if (session.works.carried && event.cancelable) event.preventDefault()
        }
        node.addEventListener('touchmove', keep, { passive: false })
        return () => node.removeEventListener('touchmove', keep)
    }
    function rollOn(direction: 1 | -1) {
        run?.scrollBy({ left: direction * runWidth * 0.7, behavior: 'smooth' })
    }
</script>

<section class="poster" class:brief>
    {#if !isDocked}
        <h2 style:--letters={longest}>
            {#if brief}{short}{:else}{#each headline as line (line)}<span>{line}</span>{/each}{/if}
        </h2>
    {/if}
    {#if prompt}
        <p class="lead" class:warning aria-live="polite">
            <span class="hc-print">{prompt}</span>
        </p>
    {/if}
    {#if !brief}
        {#if buttons}<div class="ways">{@render buttons()}</div>{/if}
        {#if aside}<div class="aside">{@render aside()}</div>{/if}
    {/if}
</section>
<section class="belt hc-on-belt" class:brief>
    <div
        class="run"
        bind:this={run}
        bind:clientWidth={runWidth}
        onwheel={roll}
        {@attach holdStill}
        onscroll={({ currentTarget }) => (rolled = currentTarget.scrollLeft)}
    >
        <div class="load" bind:clientWidth={loadWidth}>{@render belt?.()}</div>
    </div>
    {#if hasMore.back}
        <button
            type="button"
            class="more"
            aria-label="Roll the belt back"
            onclick={() => rollOn(-1)}
            ><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2 2 10 10 18"></path></svg
            ></button
        >
    {/if}
    {#if hasMore.on}
        <button
            type="button"
            class="more on"
            aria-label="Roll the belt on"
            onclick={() => rollOn(1)}
            ><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2 10 10 2 18"></path></svg
            ></button
        >
    {/if}
    {#if brief && buttons}<div class="ways">{@render buttons()}</div>{/if}
</section>

<style>
    .poster {
        display: flex;
        grid-area: poster;
        flex-direction: column;
        gap: 18px;
        min-width: 0;
        min-height: 0;
        padding: 26px 0 18px 30px;
        overflow-y: auto;
        scrollbar-width: none;
        color: var(--hc-on);
    }

    h2 {
        display: flex;
        flex-direction: column;
        margin: 0;
        font-family: var(--hc-display);
        font-size: min(58px, var(--poster) / (var(--letters) * 0.81));
        font-weight: 400;
        line-height: 0.92;
        letter-spacing: -0.017em;
        word-spacing: 0.13em;
        text-transform: uppercase;
        white-space: nowrap;
    }

    .lead {
        margin: 0;
        font-size: 20px;
        line-height: 1.36;
        text-wrap: pretty;
    }

    .warning .hc-print {
        padding-inline: 6px;
        color: var(--hc-cream);
        background: var(--hc-ink);
    }

    .ways {
        display: flex;
        flex-wrap: wrap;
        gap: 9px;
    }

    .aside {
        display: flex;
        flex-direction: column;
        gap: 10px;
        align-items: flex-start;
        min-height: 0;
        overflow-y: auto;
        font-size: 17px;
        scrollbar-width: none;
    }

    .belt {
        position: relative;
        display: flex;
        grid-area: belt;
        flex-direction: column;
        min-width: 0;
        height: 150px;
        color: var(--hc-on-belt);
        background: var(--hc-ink) var(--hc-rollers) repeat-x 0 100%;
    }

    .belt::before {
        position: absolute;
        inset: 0 0 auto;
        height: 104px;
        border-top: 3px solid var(--hc-ink);
        background: var(--hc-belt);
        content: '';
    }

    .run {
        position: relative;
        flex: none;
        height: 136px;
        overflow: auto hidden;
        overscroll-behavior-x: contain;
        scrollbar-width: none;
    }

    .load {
        display: flex;
        width: max-content;
        min-width: 100%;
        padding: 0 12px 0 30px;
    }

    /* Where a finger does not simply push the belt along. */
    .more {
        position: absolute;
        top: 3px;
        left: 0;
        display: none;
        place-items: center;
        width: 34px;
        height: 101px;
        border-right: 2px solid var(--hc-belt-line);
        color: var(--hc-gold);
        background: var(--hc-ink);
    }

    .more.on {
        right: 0;
        left: auto;
        border-right: 0;
        border-left: 2px solid var(--hc-belt-line);
    }

    .more svg {
        width: 13px;
        fill: none;
        stroke: currentColor;
        stroke-width: 3.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .more:focus-visible {
        outline: 3px solid var(--hc-gold);
        outline-offset: -3px;
    }

    @media (hover: hover) {
        .more {
            display: grid;
        }

        .more:hover {
            background: var(--hc-belt-hover);
        }
    }

    @media (height < 800px) {
        .poster:not(.brief) {
            gap: 12px;
            padding-block: 16px 12px;
        }

        h2 {
            font-size: min(46px, var(--poster) / (var(--letters) * 0.81));
        }
    }

    /* The headline runs on into the prompt, two lines in all. */
    .poster.brief {
        display: block;
        min-height: 44px;
        padding: 0 10px 4px;
        overflow: hidden;
        font-size: 15.5px;
        line-height: 20px;
    }

    .brief h2,
    .brief .lead,
    .brief .hc-print {
        display: inline;
        padding-block: 0;
        font-size: inherit;
        line-height: inherit;
    }

    .brief h2 {
        margin-right: 0.35em;
        font-size: 17.5px;
    }

    .belt.brief {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        height: auto;
        padding-bottom: 9px;
        background-position: 0 calc(100% + 5px);
    }

    .belt.brief::before {
        height: auto;
        inset-block: 0 9px;
    }

    .belt.brief .run {
        height: 94px;
    }

    .belt.brief .load {
        height: 100%;
        padding: 0 8px 0 10px;
    }

    .belt.brief .more.on {
        display: none;
    }

    .belt.brief .ways {
        position: relative;
        flex-flow: column;
        gap: 5px;
        justify-content: center;
        width: 112px;
        height: 94px;
        padding: 5px 8px 3px 7px;
        border-left: 2px solid var(--hc-ink);
        background: var(--hc-ink);
    }

    .belt.brief .ways:empty {
        display: none;
    }

    .belt.brief .ways :global(.hc-button) {
        flex: 0 1 46px;
        flex-wrap: wrap;
        gap: 0 6px;
        min-width: 0;
        min-height: 36px;
        padding: 2px 5px 3px;
        font-size: 15.5px;
        line-height: 1.05;
        white-space: normal;
    }

    .belt.brief .ways :global(.hc-button.go) {
        font-size: 13.5px;
    }

    /* A phone on its side has all this in a narrow column beside the board. */
    @media (height < 480px) and (orientation: landscape) {
        .brief h2,
        .belt.brief .run :global(.title) {
            display: none;
        }

        .belt.brief {
            grid-template-columns: minmax(0, 1fr);
        }

        .belt.brief .run {
            height: 80px;
        }

        .belt.brief .ways {
            flex-direction: row;
            width: auto;
            height: 48px;
            border-top: 2px solid var(--hc-ink);
            border-left: 0;
        }

        .belt.brief .ways :global(.hc-button) {
            flex: 1 1 0;
        }
    }
</style>
