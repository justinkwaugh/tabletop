<script lang="ts" module>
    // WebKit restyles the whole page whenever a wheel listener is added or removed, so one
    // listener, added as the first row mounts and kept, hands each wheel to the mounted row under
    // it; rows come and go from the set (docs/phone-rendering.md).
    const wheelRows = new Map<HTMLElement, (event: WheelEvent) => void>()
    let listening = false
    function dispatchWheel(event: WheelEvent) {
        const target = event.target
        if (!(target instanceof Node)) return
        for (const [row, onWheel] of wheelRows)
            if (row.contains(target)) {
                onWheel(event)
                return
            }
    }
    function listenForWheels() {
        if (listening) return
        listening = true
        window.addEventListener('wheel', dispatchWheel, { passive: false })
    }
</script>

<script lang="ts">
    import type { Snippet } from 'svelte'
    import { chainSidewaysScroll, wheelDeltaUnit } from '@tabletop/frontend-components'
    import ViewSwitch from './ViewSwitch.svelte'

    let {
        children,
        wrap,
        wide,
        unstartedSwitch,
        label = unstartedSwitch?.enabled ? 'Companies' : 'Started companies'
    }: {
        children: Snippet
        wrap: boolean
        wide: boolean
        /** Whether companies no one has started are shown too, where there are any to show. */
        unstartedSwitch?: { enabled: boolean; toggle: () => void }
        label?: string
    } = $props()

    function scrollRowOnWheel(row: HTMLElement) {
        function onWheel(event: WheelEvent) {
            if (wrap || event.shiftKey || event.ctrlKey) return
            if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
            const distance = event.deltaY * wheelDeltaUnit(event, row.clientWidth)
            const endScrollLeft = row.scrollWidth - row.clientWidth
            const atEnd =
                distance < 0 ? row.scrollLeft <= 0 : Math.ceil(row.scrollLeft) >= endScrollLeft
            if (atEnd) return
            event.preventDefault()
            row.scrollLeft += distance
        }
        wheelRows.set(row, onWheel)
        listenForWheels()
        return () => wheelRows.delete(row)
    }
</script>

<div class="company-card-layout">
    {#if unstartedSwitch}
        <div class="company-card-tools">
            <ViewSwitch
                small
                enabled={unstartedSwitch.enabled}
                onToggle={unstartedSwitch.toggle}
                label="Unstarted"
                title={unstartedSwitch.enabled
                    ? 'Companies not yet started are shown, greyed. Click to hide them.'
                    : 'Only started companies are shown. Click to show the rest, greyed.'}
            />
        </div>
    {/if}
    <div
        class="company-cards"
        class:wrap
        class:wide
        aria-label={label}
        {@attach scrollRowOnWheel}
        {@attach chainSidewaysScroll}
    >
        {@render children()}
    </div>
</div>

<style>
    .company-card-layout {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }
    .company-card-tools {
        display: flex;
        flex: none;
        justify-content: flex-end;
        gap: 12px;
        padding: 6px 10px 0;
    }
    .company-cards {
        display: flex;
        flex: 1;
        align-items: flex-start;
        align-content: flex-start;
        gap: 10px;
        padding: 10px;
        box-sizing: border-box;
        min-height: 0;
        overflow: auto;
    }
    .company-cards > :global(*) {
        flex: none;
    }
    .company-cards.wrap {
        flex-wrap: wrap;
    }
    .company-cards.wide {
        display: grid;
        grid-auto-rows: max-content;
    }
    .company-cards.wide.wrap {
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
    }
    .company-cards.wide:not(.wrap) {
        grid-auto-flow: column;
        grid-auto-columns: min(100%, 400px);
    }
</style>
