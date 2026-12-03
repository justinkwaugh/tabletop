<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import CompanyTradeContent from './CompanyTradeContent.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import { popoverBeside } from '../presentation/popoverPlacement.js'
    import type { CompanyTrades } from '../session/stockModule.svelte.js'
    import './tradePopover.css'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

    let {
        session,
        companyId,
        trades,
        anchor,
        pointerY,
        onclose
    }: {
        session: EighteenXXSessionView
        companyId: string
        trades: CompanyTrades
        anchor: BoundingBox
        pointerY: number
        onclose: () => void
    } = $props()

    let popover = $state<HTMLDivElement>()
    let size = $state({ width: 0, height: 0 })
    const position = $derived(
        popoverBeside(anchor, pointerY, size, {
            width: window.innerWidth,
            height: window.innerHeight
        })
    )

    // Removed on unmount: a close queued by a popover already replaced must not close its successor.
    function openWhileMounted(element: HTMLDivElement) {
        const closed = (event: ToggleEvent) => {
            if (event.newState === 'closed') onclose()
        }
        element.addEventListener('toggle', closed)
        element.showPopover()
        element.focus()
        return () => element.removeEventListener('toggle', closed)
    }
</script>

<div
    class="company-trade trade-popover"
    popover="auto"
    role="dialog"
    tabindex="-1"
    aria-label={`Trade ${session.companyName(companyId)} shares`}
    bind:this={popover}
    bind:offsetWidth={size.width}
    bind:offsetHeight={size.height}
    style:left={`${position.x}px`}
    style:top={`${position.y}px`}
    {@attach openWhileMounted}
>
    <div class="trade-heading">
        <CompanyToken appearance={session.mapView.stations[companyId]} size={24} />
        <strong>{session.companyName(companyId)}</strong>
    </div>
    <CompanyTradeContent
        {session}
        {trades}
        onTrade={() => {
            popover?.hidePopover()
            onclose()
        }}
    />
</div>

<style>
    .company-trade:focus {
        outline: none;
    }
    .trade-heading {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 10px;
        white-space: nowrap;
    }
</style>
