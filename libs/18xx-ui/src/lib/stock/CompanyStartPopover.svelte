<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import { popoverBeside } from '../presentation/popoverPlacement.js'
    import { holdFocus } from '@tabletop/frontend-components'
    import { dismissStart } from './startDismissal.js'
    import CompanyStartContent from './CompanyStartContent.svelte'
    import './tradePopover.css'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

    let {
        session,
        companyId,
        opener,
        anchor,
        pointerY,
        withinMap,
        onclose
    }: {
        session: EighteenXXSessionView
        companyId: string
        opener: HTMLElement
        anchor: BoundingBox
        pointerY: number
        withinMap: (node: Node) => boolean
        onclose: () => void
    } = $props()

    let size = $state({ width: 0, height: 0 })
    const position = $derived(
        popoverBeside(anchor, pointerY, size, {
            width: window.innerWidth,
            height: window.innerHeight
        })
    )

    // A manual popover, as the map press choosing the company's home must leave it open.
    function openWhileMounted(element: HTMLDivElement) {
        element.showPopover()
        const returnFocus = holdFocus(element)
        const stop = dismissStart(
            element,
            session.cardStarts,
            (node) => element.contains(node) || opener.contains(node),
            withinMap,
            onclose
        )
        return () => {
            stop()
            returnFocus()
        }
    }
</script>

<div
    class="company-start trade-popover"
    popover="manual"
    role="dialog"
    tabindex="-1"
    aria-label={`Start ${session.companyName(companyId)}`}
    bind:offsetWidth={size.width}
    bind:offsetHeight={size.height}
    style:left={`${position.x}px`}
    style:top={`${position.y}px`}
    {@attach openWhileMounted}
>
    <CompanyStartContent {session} {companyId} />
</div>

<style>
    .company-start {
        max-width: min(360px, calc(100vw - 16px));
    }
    .company-start:focus {
        outline: none;
    }
</style>
