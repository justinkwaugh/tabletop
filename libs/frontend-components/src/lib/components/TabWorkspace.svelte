<script lang="ts">
    import type {
        WorkspaceTab,
        WorkspaceFixedPane,
        WorkspaceAttention,
        WorkspaceTabOption
    } from './workspaceTypes.js'
    import {
        initialSidebarTabs,
        restoreWorkspaceTabs,
        saveWorkspace,
        type SavedWorkspace,
        type InitialWorkspace
    } from './workspacePersistence.js'
    import { onMount, tick, untrack, type Snippet } from 'svelte'
    import type { Point } from '@tabletop/common'
    import { chainSidewaysScroll } from '../utils/scrollChain.js'
    import { findHistoryPanel } from './historyPanel.svelte.js'
    import { pointDistance } from '../utils/pointDistance.js'
    import { moveToIndex } from '../utils/moveToIndex.js'
    import {
        type WorkspaceInitialSplit,
        activateTab,
        closeTab,
        addTab,
        deletePane,
        mergeTabs,
        paneOfLoneTab,
        maxSplitRatio,
        minSplitRatio,
        moveTabAcross,
        orderPaneTabs,
        tabDragIndex,
        tabDragShift,
        withdrawTabs,
        type TabDrag,
        resizeSplit,
        splitPane,
        insertPane,
        MAX_WORKSPACE_PANES,
        type InsertPlace,
        showAsPane,
        showAsStrip,
        swapSplit,
        workspaceLayout,
        type DividerLayout,
        type WorkspaceNode,
        type WorkspacePane,
        type PaneLayout,
        type WorkspaceRect
    } from './tabWorkspace.js'
    import {
        dividerLine,
        insertedRect,
        insertZones,
        panesFit,
        type InsertZone
    } from './workspaceGeometry.js'
    import {
        atSamePoint,
        snapToLevel,
        turnCrossing,
        workspaceCrossings,
        type BlockedCrossing,
        type WorkspaceCrossing,
        type WorkspaceMeasure
    } from './workspaceCrossings.js'
    let {
        tabs,
        children,
        selected = $bindable<string | undefined>(),
        label = 'Workspace',
        splittable = true,
        initialSplit,
        initialLayout,
        fixedPane,
        endPane,
        tabTitle,
        tabOptions = () => [],
        attention,
        savedLayout,
        onLayoutChange,
        fixedPaneDeleted = $bindable(false),
        endPaneShown = $bindable(false),
        foldEndPane = false,
        historyTabs = []
    }: {
        tabs: readonly WorkspaceTab[]
        children: Snippet<[string, boolean, boolean]>
        savedLayout?: unknown
        onLayoutChange?: (value: SavedWorkspace) => void
        tabTitle?: Snippet<[string]>
        /** The choices a tab's content offers, shown at the top of its pane's menu. */
        tabOptions?: (id: string) => readonly WorkspaceTabOption[]
        attention?: WorkspaceAttention
        selected?: string
        label?: string
        fixedPane?: WorkspaceFixedPane
        splittable?: boolean
        initialSplit?: WorkspaceInitialSplit
        initialLayout?: InitialWorkspace
        fixedPaneDeleted?: boolean
        endPane?: WorkspaceFixedPane
        endPaneShown?: boolean
        /** Shows the end pane's tabs in the main pane while keeping the end pane saved. */
        foldEndPane?: boolean
        /** The tabs the game's history can be read in, the best first. */
        historyTabs?: readonly string[]
    } = $props()
    const instanceId = $props.id()
    const closableTabs = $derived(tabs.filter((tab) => tab.closable !== false).map((tab) => tab.id))
    const recordedClosableTabs = $derived(
        closableTabs.filter((id) => !tabs.find((tab) => tab.id === id)?.optional)
    )
    const initial = untrack(() =>
        restoreWorkspaceTabs(savedLayout, tabs, {
            sidebar: fixedPane?.tabs,
            initialSplit,
            initialLayout,
            end: endPane?.tabs
        })
    )
    type SideId = 'fixed' | 'end'
    const sideIds: readonly SideId[] = ['fixed', 'end']
    function emptySide(id: SideId): WorkspacePane {
        return { kind: 'pane', id, tabs: [], active: undefined }
    }
    let root: WorkspaceNode = $state(initial.root)
    let sides: Record<SideId, WorkspacePane> = $state({
        fixed: initial.fixed,
        end: initial.end ?? emptySide('end')
    })
    let foldedEndTabs: string[] | undefined = $state()
    fixedPaneDeleted = untrack(() => initial.fixedPaneDeleted && !!fixedPane?.deletable)
    endPaneShown = untrack(() => !!initial.end && !!endPane)
    const sideConfigs = $derived<Record<SideId, WorkspaceFixedPane | undefined>>({
        fixed: fixedPane,
        end: endPane
    })
    let lastLayout = JSON.stringify(
        saveWorkspace(
            initial.root,
            fixedPaneDeleted ? undefined : initial.fixed,
            untrack(() => recordedClosableTabs),
            endPaneShown ? initial.end : undefined
        )
    )
    $effect(() => {
        if (resize) return
        const unfolded = foldedEndTabs ? withdrawTabs(root, foldedEndTabs) : undefined
        const value = saveWorkspace(
            unfolded?.root ?? root,
            fixedPaneDeleted ? undefined : sides.fixed,
            recordedClosableTabs,
            !endPaneShown
                ? undefined
                : unfolded
                  ? { ...emptySide('end'), tabs: unfolded.withdrawn }
                  : sides.end
        )
        const serialized = JSON.stringify(value)
        if (serialized === lastLayout) return
        lastLayout = serialized
        untrack(() => onLayoutChange?.(value))
    })
    $effect(() => {
        const fold = foldEndPane && endPaneShown
        untrack(() => {
            if (fold && !foldedEndTabs) {
                foldedEndTabs = sides.end.tabs
                root = mergeTabs(root, sides.end)
                sides.end = emptySide('end')
            } else if (!fold && foldedEndTabs) {
                const returning = withdrawTabs(root, foldedEndTabs)
                root = returning.root
                sides.end = {
                    ...emptySide('end'),
                    tabs: returning.withdrawn,
                    active: returning.withdrawn[0]
                }
                foldedEndTabs = undefined
            }
        })
    })
    const DefaultStripHeight = 60
    let stripHeights: Record<string, number> = $state({})
    function stripHeight({ active }: WorkspacePane) {
        return (active && stripHeights[active]) || DefaultStripHeight
    }
    /** Whether the pane's tab can be a strip, and what stands in the way of making it one now. */
    function stripOffer({ pane }: PaneLayout) {
        const tab = tabs.find((candidate) => candidate.id === pane.active)
        if (!splittable || isSide(pane.id) || !tab?.strip) return undefined
        if (pane.tabs.length > 1) return { blocked: 'A strip holds a single tab' }
        const shown = workspaceLayout(showAsStrip(root, pane.id)).panes.find(
            (item) => item.pane.id === pane.id
        )
        return shown?.strip ? {} : { blocked: 'A strip goes above or below another pane' }
    }
    function closeStrip(pane: string, tab: string) {
        removeTab(tab)
        root = deletePane(root, pane)
    }
    const mainLayout = $derived(workspaceLayout(root, stripHeight))
    function sideShown(id: SideId) {
        if (!sideConfigs[id]) return false
        return id === 'fixed' ? !fixedPaneDeleted : endPaneShown && !foldedEndTabs
    }
    function sideAddable(id: SideId) {
        if (!sideConfigs[id]) return false
        return id === 'fixed' ? fixedPaneDeleted : !endPaneShown && !foldEndPane
    }
    function sidePane(pane: WorkspacePane): PaneLayout {
        return { pane, x: 0, y: 0, width: 100, height: 100, yPx: 0, heightPx: 0, strip: false }
    }
    const shownSides = $derived(sideIds.filter(sideShown))
    const layout = $derived({
        ...mainLayout,
        panes: [...mainLayout.panes, ...shownSides.map((id) => sidePane(sides[id]))]
    })
    function isSide(pane: string): pane is SideId {
        return (sideIds as readonly string[]).includes(pane)
    }
    function sideConfig(pane: string) {
        return isSide(pane) ? sideConfigs[pane] : undefined
    }
    function paneTarget(pane: string) {
        return sideConfig(pane)?.target
    }
    function updateSide(id: SideId, update: (pane: WorkspacePane) => WorkspaceNode) {
        const next = update(sides[id])
        if (next.kind === 'pane') sides[id] = next
    }
    function closeMenuThen(action: () => void) {
        // Acting unmounts the pressed button before popovertargetaction would run, so close the menu first.
        return (event: MouseEvent & { currentTarget: HTMLElement }) => {
            event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
            action()
        }
    }
    const attentionPane = $derived(
        attention ? layout.panes.find((item) => item.pane.active === attention.tab) : undefined
    )
    const attentionLabelId = `${instanceId}-attention`
    function paneRect(item: WorkspaceRect) {
        return `left: ${item.x}%; top: calc(${item.y}% + ${item.yPx}px); width: ${item.width}%; height: calc(${item.height}% + ${item.heightPx}px)`
    }
    function paneLabel(item: PaneLayout) {
        return isSide(item.pane.id)
            ? sideConfig(item.pane.id)?.label
            : `${label} pane ${layout.panes.indexOf(item) + 1}`
    }
    function mountPane(node: HTMLElement, target: HTMLElement | undefined) {
        const home = node.parentNode
        // Re-inserting a panel resets every scroll position inside it.
        function move(next: HTMLElement | undefined) {
            const parent = next ?? home
            if (parent && node.parentNode !== parent) parent.appendChild(node)
        }
        move(target)
        return {
            update: move,
            destroy() {
                node.remove()
            }
        }
    }
    function availableTabs(pane: string) {
        return tabs.filter(
            (tab) =>
                accepts(tab.id, pane) &&
                !layout.panes.some((item) => item.pane.tabs.includes(tab.id))
        )
    }
    function holdsLastMainTab(item: PaneLayout) {
        return !splittable && !isSide(item.pane.id) && item.pane.tabs.length === 1
    }
    function tabsInOtherPanes(pane: string) {
        if (splittable) return []
        return tabs.filter((tab) => {
            const source = layout.panes.find(
                (item) => item.pane.id !== pane && item.pane.tabs.includes(tab.id)
            )
            return !!source && !holdsLastMainTab(source) && accepts(tab.id, pane)
        })
    }
    function accepts(tab: string, pane: string) {
        if (layout.panes.some((item) => item.strip && item.pane.id === pane)) return false
        return !isSide(pane) || !!sideConfig(pane)?.tabs.includes(tab)
    }
    function activate(tab: string) {
        root = activateTab(root, tab)
        for (const id of sideIds)
            if (sides[id].tabs.includes(tab)) sides[id] = { ...sides[id], active: tab }
    }
    let element: HTMLDivElement
    let workspaceWidth = $state(0)
    let workspaceHeight = $state(0)
    const menuWidth = 200
    const menuGap = 4
    const windowMargin = 8
    let menuButton: HTMLElement | undefined
    let menuPosition = $state({ top: 'auto', bottom: 'auto', right: '0', maxHeight: '70dvh' })
    function placeMenuOnRoomierSide(button: HTMLElement) {
        menuButton = button
        const rect = button.getBoundingClientRect()
        const right = `${Math.max(windowMargin, window.innerWidth - Math.max(menuWidth + windowMargin, rect.right))}px`
        const below = window.innerHeight - rect.bottom
        const maxHeight = `min(70dvh, ${Math.max(below, rect.top) - menuGap - windowMargin}px)`
        menuPosition =
            below >= rect.top
                ? { top: `${rect.bottom + menuGap}px`, bottom: 'auto', right, maxHeight }
                : {
                      top: 'auto',
                      bottom: `${window.innerHeight - rect.top + menuGap}px`,
                      right,
                      maxHeight
                  }
    }
    function placeOpenMenu() {
        if (menuButton) placeMenuOnRoomierSide(menuButton)
    }
    let dragged: string | undefined = $state()
    let pendingDrop: { tab: string; pane: string; beforeTab?: string } | undefined
    let pendingInsert: { tab: string; place: InsertPlace } | undefined
    let insertTarget: string | undefined = $state()
    const roomForPane = $derived(mainLayout.panes.length < MAX_WORKSPACE_PANES)
    function changeFits(changed: WorkspaceNode) {
        return panesFit(
            mainLayout.panes,
            workspaceLayout(changed, stripHeight).panes,
            { width: workspaceWidth, height: workspaceHeight },
            minPaneSize
        )
    }
    function tooSmallTo(changed: WorkspaceNode) {
        if (changed === root) return `A layout holds at most ${MAX_WORKSPACE_PANES} panes`
        return changeFits(changed) ? undefined : 'There isn’t room for another pane here'
    }
    function insertObstacle(divider: DividerLayout) {
        if (divider.betweenStrips) return 'Strips stay together'
        return tooSmallTo(roomForPane ? insertPane(root, dividerPlace(divider)).root : root)
    }
    function dividerPlace(divider: DividerLayout): InsertPlace {
        return { kind: 'divider', split: divider.split.id }
    }
    // Moving a pane's only tab closes that pane, so it makes no more panes.
    function insertTakes(tab: string, place: InsertPlace) {
        const closing = paneOfLoneTab(root, tab)
        if (!roomForPane && !closing) return false
        const inserted = insertPane(root, place).root
        return changeFits(closing ? deletePane(inserted, closing) : inserted)
    }
    function moveToInsertedPane(tab: string, place: InsertPlace) {
        const closing = paneOfLoneTab(root, tab)
        const inserted = insertPane(root, place)
        root = inserted.root
        transfer(tab, inserted.pane)
        if (closing) root = deletePane(root, closing)
    }
    const zones = $derived(
        splittable
            ? insertZones(mainLayout.dividers.filter((divider) => !divider.betweenStrips))
            : []
    )
    const armedZones = $derived.by(() => {
        const tab = dragged
        return tab ? zones.filter((zone) => insertTakes(tab, zone.place)) : []
    })
    const targetZone = $derived(armedZones.find((zone) => zone.key === insertTarget))
    function dragOverZone(event: DragEvent, zone: InsertZone) {
        event.preventDefault()
        event.stopPropagation()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
        insertTarget = zone.key
        dropTarget = undefined
        insertBefore = undefined
    }
    function dropOnZone(event: DragEvent, zone: InsertZone) {
        if (!dragged) return
        event.preventDefault()
        event.stopPropagation()
        pendingInsert = { tab: dragged, place: zone.place }
    }
    let insertBefore: string | undefined = $state()
    let dropTarget: string | undefined = $state()
    let pressedTab: string | undefined
    let pointerFocusedTab: string | undefined = $state()
    function pressTab(id: string) {
        pressedTab = id
        setTimeout(() => (pressedTab = undefined))
    }
    function focusTab(id: string) {
        // Focus coming back with the window keeps the mode it left with.
        if (pressedTab === id) pointerFocusedTab = id
        else if (pointerFocusedTab !== id) pointerFocusedTab = undefined
    }
    function blurTab(id: string) {
        if (pointerFocusedTab === id && document.hasFocus()) pointerFocusedTab = undefined
    }
    let resize:
        | {
              id: string
              start: number
              extent: number
              ratio: number
              axis: 'horizontal' | 'vertical'
              snappedAt?: Point
          }
        | undefined = $state()
    $effect(() => {
        const tab = selected
        if (tab) untrack(() => activate(tab))
    })
    function select(tab: string) {
        activate(tab)
        selected = tab
    }
    function tabIdOf(tab: string) {
        return `${instanceId}-tab-${encodeURIComponent(tab)}`
    }
    const historyTab = $derived(
        historyTabs.find((tab) => layout.panes.some(({ pane }) => pane.tabs.includes(tab)))
    )
    const historyPanel = findHistoryPanel()
    onMount(() =>
        historyPanel?.placeAt({
            get available() {
                return historyTab !== undefined
            },
            open: () => {
                if (historyTab) select(historyTab)
            },
            element: () => (historyTab && document.getElementById(tabIdOf(historyTab))) || undefined
        })
    )
    function transfer(tab: string, pane: string, beforeTab?: string) {
        if (!accepts(tab, pane)) return
        const moved = moveTabAcross(
            root,
            sideIds.map((id) => sides[id]),
            tab,
            pane,
            beforeTab
        )
        root = moved.root
        sideIds.forEach((id, index) => (sides[id] = moved.sides[index]))
        selected = tab
        void tick().then(() => document.getElementById(tabIdOf(tab))?.focus())
    }
    function deleteSidePane(id: SideId) {
        root = mergeTabs(root, sides[id])
        sides[id] = emptySide(id)
        if (id === 'fixed') fixedPaneDeleted = true
        else endPaneShown = false
    }
    function addSidePane(id: SideId) {
        const home =
            id === 'fixed' && fixedPane
                ? initialSidebarTabs(fixedPane.tabs, initialLayout).filter((tab) =>
                      accepts(tab, 'fixed')
                  )
                : []
        const returning = withdrawTabs(root, home)
        root = returning.root
        sides[id] = { ...emptySide(id), tabs: returning.withdrawn, active: returning.withdrawn[0] }
        if (id === 'fixed') fixedPaneDeleted = false
        else endPaneShown = true
    }
    let drag: (TabDrag & { pane: string; startY: number }) | undefined = $state()
    function dragShift(pane: string, tab: string) {
        return drag?.pane === pane ? tabDragShift(drag, tab) : 0
    }
    function orderTabs(pane: string, order: readonly string[]) {
        if (isSide(pane)) sides[pane] = { ...sides[pane], tabs: [...order] }
        else root = orderPaneTabs(root, pane, order)
    }
    function startDrag(event: PointerEvent, pane: WorkspacePane, tab: string) {
        const grip = event.currentTarget
        const row = grip instanceof HTMLElement ? grip.parentElement : null
        if (!(grip instanceof HTMLElement) || !row || event.button !== 0) return
        event.preventDefault()
        grip.setPointerCapture(event.pointerId)
        drag = {
            pane: pane.id,
            tab,
            tabs: pane.tabs,
            startY: event.clientY,
            rowHeight: row.getBoundingClientRect().height,
            offset: 0
        }
    }
    function moveDrag(event: PointerEvent) {
        if (drag) drag = { ...drag, offset: event.clientY - drag.startY }
    }
    function dropDrag() {
        if (!drag) return
        const index = tabDragIndex(drag)
        if (index !== drag.tabs.indexOf(drag.tab))
            orderTabs(drag.pane, moveToIndex(drag.tabs, drag.tab, index))
        drag = undefined
    }
    function reorderKeys(event: KeyboardEvent, pane: WorkspacePane, tab: string) {
        const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
        const index = pane.tabs.indexOf(tab) + step
        if (!step || index < 0 || index >= pane.tabs.length) return
        event.preventDefault()
        const grip = event.currentTarget
        orderTabs(pane.id, moveToIndex(pane.tabs, tab, index))
        if (grip instanceof HTMLElement) void tick().then(() => grip.focus())
    }
    function removeTab(tab: string) {
        if (!closableTabs.includes(tab)) return
        root = closeTab(root, tab)
        for (const id of sideIds) updateSide(id, (pane) => closeTab(pane, tab))
        if (selected === tab) selected = undefined
    }
    function addWidget(tab: string, pane: string) {
        if (layout.panes.some((item) => item.pane.tabs.includes(tab))) transfer(tab, pane)
        else {
            if (isSide(pane)) updateSide(pane, (side) => addTab(side, tab, pane))
            else root = addTab(root, tab, pane)
            selected = tab
        }
    }
    function drop(event: DragEvent, pane: string, beforeTab?: string) {
        if (!dragged || !accepts(dragged, pane)) return
        event.preventDefault()
        event.stopPropagation()
        pendingDrop = { tab: dragged, pane, beforeTab }
    }
    function finishDrag() {
        if (pendingDrop) transfer(pendingDrop.tab, pendingDrop.pane, pendingDrop.beforeTab)
        if (pendingInsert) moveToInsertedPane(pendingInsert.tab, pendingInsert.place)
        pendingDrop = undefined
        pendingInsert = undefined
        insertTarget = undefined
        dragged = undefined
        dropTarget = undefined
        insertBefore = undefined
    }
    function dragOver(event: DragEvent, pane: string, beforeTab?: string) {
        if (!dragged || !accepts(dragged, pane)) return
        event.preventDefault()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
        event.stopPropagation()
        dropTarget = pane
        insertTarget = undefined
        insertBefore = beforeTab
    }
    function tabKeys(event: KeyboardEvent, paneId: string, tabId: string) {
        const pane = layout.panes.find((item) => item.pane.id === paneId)?.pane
        if (!pane) return
        if (
            splittable &&
            event.altKey &&
            event.shiftKey &&
            ['ArrowLeft', 'ArrowRight'].includes(event.key)
        ) {
            event.preventDefault()
            const panes = layout.panes.filter((item) => accepts(tabId, item.pane.id))
            const index = panes.findIndex((item) => item.pane.id === paneId)
            const next =
                (index + (event.key === 'ArrowRight' ? 1 : -1) + panes.length) % panes.length
            transfer(tabId, panes[next].pane.id)
            return
        }
        // Left/Right belong to the history keys on a clicked tab. :focus-visible can't
        // tell a click from the keyboard: Chromium turns it on at the first key press.
        if (pointerFocusedTab === tabId && ['ArrowLeft', 'ArrowRight'].includes(event.key)) return
        const index = pane.tabs.indexOf(tabId)
        const next =
            event.key === 'ArrowRight'
                ? (index + 1) % pane.tabs.length
                : event.key === 'ArrowLeft'
                  ? (index - 1 + pane.tabs.length) % pane.tabs.length
                  : event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? pane.tabs.length - 1
                      : undefined
        if (next === undefined) return
        event.preventDefault()
        select(pane.tabs[next])
        document.getElementById(tabIdOf(pane.tabs[next]))?.focus()
    }
    const minPaneSize = 100
    function startResize(event: MouseEvent, divider: DividerLayout) {
        if (divider.fixedAt) return
        if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return
        event.preventDefault()
        const rect = element.getBoundingClientRect()
        const vertical = divider.split.axis === 'vertical'
        resize = {
            id: divider.split.id,
            axis: divider.split.axis,
            ratio: divider.split.ratio,
            start: vertical ? event.clientX : event.clientY,
            extent: vertical
                ? (rect.width * divider.width) / 100
                : (rect.height * divider.height) / 100 + divider.heightPx
        }
        if (event instanceof PointerEvent) event.currentTarget.setPointerCapture(event.pointerId)
    }
    function moveResize(event: MouseEvent) {
        if (!resize) return
        const coordinate = resize.axis === 'vertical' ? event.clientX : event.clientY
        const minRatio = (minPaneSize / resize.extent) * 100
        const dragged = resize.ratio + ((coordinate - resize.start) / resize.extent) * 100
        const ratio = Math.max(minRatio, Math.min(100 - minRatio, dragged))
        const snap = snapToLevel(root, resize.id, ratio, measure)
        resize.snappedAt = snap?.crossing
        root = resizeSplit(root, resize.id, snap?.ratio ?? ratio)
    }
    function endResize(event: MouseEvent) {
        moveResize(event)
        if (resize?.snappedAt) markSnappedCrossing(resize.snappedAt)
        resize = undefined
    }
    const measure: WorkspaceMeasure = $derived({
        size: { width: workspaceWidth, height: workspaceHeight },
        stripHeight,
        smallestPane: minPaneSize
    })
    const crossings = $derived(
        workspaceWidth && workspaceHeight
            ? workspaceCrossings(root, measure)
            : { turnable: [], blocked: [] }
    )
    const crossingReach = 48
    const snappedCrossingShownFor = 3000
    let pointer: Point | undefined = $state()
    let snappedCrossing: Point | undefined = $state()
    let snappedCrossingTimer: ReturnType<typeof setTimeout> | undefined
    function markSnappedCrossing(point: Point) {
        snappedCrossing = point
        clearTimeout(snappedCrossingTimer)
        snappedCrossingTimer = setTimeout(
            () => (snappedCrossing = undefined),
            snappedCrossingShownFor
        )
    }
    function trackPointer(event: PointerEvent) {
        if (event.pointerType !== 'mouse') return
        const onDivider = event.target instanceof Element && !!event.target.closest('.divider')
        const box = element.getBoundingClientRect()
        pointer = onDivider
            ? undefined
            : { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    function forgetPointerOutsideWindow(event: PointerEvent) {
        if (!event.relatedTarget) pointer = undefined
    }
    function crossingShown(point: Point) {
        const snapped = resize?.snappedAt ?? snappedCrossing
        if (snapped && atSamePoint(snapped, point)) return true
        return !resize && !!pointer && pointDistance(pointer, point) <= crossingReach
    }
    async function runThrough(crossing: WorkspaceCrossing, button: HTMLButtonElement) {
        const focused = document.activeElement === button
        root = turnCrossing(root, crossing, measure)
        snappedCrossing = undefined
        if (!focused) return
        await tick()
        const index = crossings.turnable.findIndex((item) =>
            atSamePoint(item.point, crossing.point)
        )
        element.querySelectorAll<HTMLButtonElement>('button.crossing')[index]?.focus()
    }
    function joinedLineStyle({ joinedAxis, brokenLine, joinedSpan }: WorkspaceCrossing) {
        const { from, to } = joinedSpan
        return joinedAxis === 'vertical'
            ? `left: ${brokenLine.before}px; top: ${from}px; height: ${to - from}px`
            : `top: ${brokenLine.before}px; left: ${from}px; width: ${to - from}px`
    }
    const blockedReasons: Record<BlockedCrossing['reason'], string> = {
        partway: "These lines can't become one: the line would stop partway across a pane",
        'too-small': "These lines can't become one: a pane would be left too small"
    }
    function cancelResize() {
        if (resize) root = resizeSplit(root, resize.id, resize.ratio)
        resize = undefined
    }
    function resizeKeys(event: KeyboardEvent, divider: DividerLayout) {
        if (divider.fixedAt) return
        const { axis, ratio, id } = divider.split
        const next =
            event.key === (axis === 'vertical' ? 'ArrowLeft' : 'ArrowUp')
                ? ratio - 2
                : event.key === (axis === 'vertical' ? 'ArrowRight' : 'ArrowDown')
                  ? ratio + 2
                  : event.key === 'Home'
                    ? minSplitRatio
                    : event.key === 'End'
                      ? maxSplitRatio
                      : undefined
        if (next === undefined) return
        event.preventDefault()
        root = resizeSplit(root, id, next)
    }
</script>

<svelte:window
    onpointermove={trackPointer}
    onpointerout={forgetPointerOutsideWindow}
    onmousemove={moveResize}
    onmouseup={endResize}
    onblur={cancelResize}
    onresize={placeOpenMenu}
/>

<div
    class="workspace"
    aria-label={label}
    bind:this={element}
    bind:clientWidth={workspaceWidth}
    bind:clientHeight={workspaceHeight}
>
    {#snippet paneHeader(item: PaneLayout)}
        {@const menuId = `${instanceId}-menu-${item.pane.id}`}
        {@const side = isSide(item.pane.id)}
        {@const openTab = tabs.find((tab) => tab.id === item.pane.active)}
        {@const openTabOptions = openTab ? tabOptions(openTab.id) : []}
        {@const paneSplits = splittable && !side}
        {@const addableSides = side ? [] : sideIds.filter(sideAddable)}
        {@const deletableSide =
            isSide(item.pane.id) && sideConfigs[item.pane.id]?.deletable ? item.pane.id : undefined}
        {@const paneActions = paneSplits || addableSides.length > 0}
        <section
            class="pane"
            class:fixed={side}
            class:strip={item.strip}
            class:drop-target={dropTarget === item.pane.id}
            class:attention={item === attentionPane}
            aria-label={paneLabel(item)}
            use:mountPane={paneTarget(item.pane.id)}
            style={paneRect(item)}
            ondragover={(event) => dragOver(event, item.pane.id)}
            ondrop={(event) => drop(event, item.pane.id)}
        >
            <header>
                {#if !item.strip}<div
                        class="tabs"
                        role="tablist"
                        {@attach chainSidewaysScroll}
                        aria-label={side
                            ? `${sideConfig(item.pane.id)?.label} tabs`
                            : `${label} tabs ${layout.panes.indexOf(item) + 1}`}
                    >
                        {#each item.pane.tabs as id (id)}
                            {@const tab = tabs.find((tab) => tab.id === id)}
                            <button
                                class:insert-before={insertBefore === id && dragged !== id}
                                class:attention={attention?.tab === id}
                                aria-describedby={attention?.tab === id
                                    ? attentionLabelId
                                    : undefined}
                                role="tab"
                                id={tabIdOf(id)}
                                aria-selected={item.pane.active === id}
                                aria-controls={`${instanceId}-panel-${encodeURIComponent(id)}`}
                                tabindex={item.pane.active === id ? 0 : -1}
                                draggable={splittable}
                                onclick={() => select(id)}
                                onkeydown={(event) => tabKeys(event, item.pane.id, id)}
                                onpointerdown={() => pressTab(id)}
                                class:pointer-focused={pointerFocusedTab === id}
                                onfocus={() => focusTab(id)}
                                onblur={() => blurTab(id)}
                                title={splittable
                                    ? 'Drag to reorder or move to another pane; Alt+Shift+Left/Right moves between panes'
                                    : undefined}
                                ondragover={(event) => dragOver(event, item.pane.id, id)}
                                ondrop={(event) => drop(event, item.pane.id, id)}
                                ondragstart={(event) => {
                                    dragged = id
                                    if (event.dataTransfer) {
                                        event.dataTransfer.effectAllowed = 'move'
                                        event.dataTransfer.setData('text/plain', id)
                                    }
                                }}
                                ondragend={finishDrag}
                            >
                                {#if tabTitle}{@render tabTitle(id)}{/if}<span
                                    class:has-short={!!tab?.shortLabel}>{tab?.label}</span
                                >{#if tab?.shortLabel}<span class="short-label"
                                        >{tab.shortLabel}</span
                                    >{/if}{#if attention?.tab === id}<span
                                        class="attention-label"
                                        aria-hidden="true"
                                        >· <span id={attentionLabelId}>{attention.label}</span
                                        ></span
                                    >{/if}
                            </button>
                        {/each}
                    </div>{/if}
                {#if paneActions || deletableSide || item.pane.tabs.length || availableTabs(item.pane.id).length || tabsInOtherPanes(item.pane.id).length}<div
                        class="split-controls"
                    >
                        <button
                            class="split-button"
                            aria-label={`Pane options for ${paneLabel(item)}`}
                            title="Pane options"
                            popovertarget={menuId}
                            onclick={(event) => placeMenuOnRoomierSide(event.currentTarget)}
                        >
                            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"
                                ><path
                                    d="M4 9v2m6-2v2m6-2v2"
                                    stroke-width="3"
                                    stroke-linecap="round"
                                ></path></svg
                            >
                        </button>
                        <div
                            class="widget-menu"
                            id={menuId}
                            popover
                            style:top={menuPosition.top}
                            style:bottom={menuPosition.bottom}
                            style:right={menuPosition.right}
                            style:max-height={menuPosition.maxHeight}
                            ontoggle={(event) => {
                                if (event.newState !== 'closed') return
                                menuButton = undefined
                                drag = undefined
                            }}
                        >
                            {#if openTabOptions.length}
                                <strong>{openTab?.label}</strong>
                                {#each openTabOptions as option (option.label)}
                                    <div class="tab-option" role="group" aria-label={option.label}>
                                        <span>{option.label}</span>
                                        <div class="tab-choices">
                                            {#each option.choices as choice (choice.value)}<button
                                                    aria-pressed={choice.value === option.value}
                                                    onclick={() => option.onSelect(choice.value)}
                                                    >{choice.label}</button
                                                >{/each}
                                        </div>
                                    </div>
                                {/each}
                                <hr />
                            {/if}
                            {#if item.strip && item.pane.active}
                                {@const stripTab = item.pane.active}
                                <button
                                    class="add-tab"
                                    onclick={closeMenuThen(
                                        () => (root = showAsPane(root, item.pane.id))
                                    )}>Show as pane</button
                                >
                                {#if closableTabs.includes(stripTab)}<button
                                        class="delete-pane"
                                        onclick={closeMenuThen(() =>
                                            closeStrip(item.pane.id, stripTab)
                                        )}>Close strip</button
                                    >{/if}
                            {:else}
                                {#if openTabOptions.length && paneActions}<strong>Split pane</strong
                                    >{/if}
                                {#if addableSides.length}
                                    <div class="pane-actions">
                                        {#each addableSides as id (id)}
                                            {@const edge = id === 'fixed' ? 2 : 12}
                                            <button
                                                aria-label={`Add ${sideConfigs[id]?.label} pane`}
                                                title={id === 'fixed'
                                                    ? 'Split left'
                                                    : 'Split right'}
                                                onclick={closeMenuThen(() => addSidePane(id))}
                                            >
                                                <svg
                                                    viewBox="0 0 20 20"
                                                    width="18"
                                                    height="18"
                                                    aria-hidden="true"
                                                    ><rect x="2" y="3" width="16" height="14" rx="1"
                                                    ></rect><rect
                                                        class="split-side"
                                                        x={edge}
                                                        y="3"
                                                        width="6"
                                                        height="14"
                                                    ></rect><path
                                                        d={`M${id === 'fixed' ? 8 : 12} 3v14`}
                                                    ></path></svg
                                                >
                                            </button>
                                        {/each}
                                    </div>
                                {:else if paneSplits}
                                    <div class="pane-actions">
                                        {#each ['horizontal', 'vertical'] as const as axis (axis)}
                                            {@const obstacle = tooSmallTo(
                                                splitPane(root, item.pane.id, axis)
                                            )}
                                            <button
                                                aria-label={`Split pane ${layout.panes.indexOf(item) + 1} ${axis === 'horizontal' ? 'horizontally' : 'vertically'}`}
                                                title={obstacle ??
                                                    (axis === 'horizontal'
                                                        ? 'Split top / bottom'
                                                        : 'Split left / right')}
                                                disabled={!!obstacle}
                                                onclick={closeMenuThen(
                                                    () =>
                                                        (root = splitPane(root, item.pane.id, axis))
                                                )}
                                            >
                                                <svg
                                                    viewBox="0 0 20 20"
                                                    width="18"
                                                    height="18"
                                                    aria-hidden="true"
                                                    ><rect x="2" y="3" width="16" height="14" rx="1"
                                                    ></rect>{#if axis === 'horizontal'}<path
                                                            d="M2 10h16"
                                                        ></path>{:else}<path d="M10 3v14"
                                                        ></path>{/if}</svg
                                                >
                                            </button>
                                        {/each}
                                    </div>
                                {/if}
                                {@const offer = stripOffer(item)}
                                {#if offer}
                                    <button
                                        class="add-tab"
                                        disabled={!!offer.blocked}
                                        title={offer.blocked}
                                        onclick={closeMenuThen(
                                            () => (root = showAsStrip(root, item.pane.id))
                                        )}>Show as strip</button
                                    >
                                {/if}
                                {#if item.pane.tabs.length}{#if paneActions}<hr />{/if}
                                    <strong>Current tabs</strong>
                                    {#each item.pane.tabs as id (id)}
                                        {@const tabLabel = tabs.find((tab) => tab.id === id)?.label}
                                        <div
                                            class="existing-tab"
                                            class:dragging={drag?.pane === item.pane.id &&
                                                drag.tab === id}
                                            class:reordering={drag?.pane === item.pane.id}
                                            style:transform={drag?.pane === item.pane.id
                                                ? `translateY(${dragShift(item.pane.id, id)}px)`
                                                : undefined}
                                        >
                                            {#if !splittable && item.pane.tabs.length > 1}<button
                                                    class="reorder-tab"
                                                    aria-label={`Move ${tabLabel} tab`}
                                                    title="Drag to reorder; Arrow Up/Down moves"
                                                    onpointerdown={(event) =>
                                                        startDrag(event, item.pane, id)}
                                                    onpointermove={moveDrag}
                                                    onpointerup={dropDrag}
                                                    onpointercancel={() => (drag = undefined)}
                                                    onlostpointercapture={() => (drag = undefined)}
                                                    onkeydown={(event) =>
                                                        reorderKeys(event, item.pane, id)}
                                                    ><svg
                                                        viewBox="0 0 20 20"
                                                        width="14"
                                                        height="14"
                                                        aria-hidden="true"
                                                        ><path
                                                            d="M7 5h.01M13 5h.01M7 10h.01M13 10h.01M7 15h.01M13 15h.01"
                                                        ></path></svg
                                                    ></button
                                                >{/if}
                                            <span class="tab-label">{tabLabel}</span>
                                            {#if closableTabs.includes(id) && !holdsLastMainTab(item)}<button
                                                    class="close-tab"
                                                    aria-label={`Close ${id} tab`}
                                                    title="Close tab"
                                                    onclick={() => removeTab(id)}
                                                    ><svg
                                                        viewBox="0 0 20 20"
                                                        width="14"
                                                        height="14"
                                                        aria-hidden="true"
                                                        ><path d="m5 5 10 10M15 5 5 15"></path></svg
                                                    ></button
                                                >{/if}
                                        </div>
                                    {/each}
                                {/if}
                                {#if tabsInOtherPanes(item.pane.id).length}{#if paneActions || item.pane.tabs.length}<hr
                                        />{/if}
                                    <strong>Move here</strong>
                                    {#each tabsInOtherPanes(item.pane.id) as tab (tab.id)}
                                        <button
                                            class="add-tab"
                                            onclick={closeMenuThen(() =>
                                                transfer(tab.id, item.pane.id)
                                            )}
                                        >
                                            {tab.label}
                                        </button>
                                    {/each}
                                {/if}
                                {#if availableTabs(item.pane.id).length}{#if paneActions || item.pane.tabs.length || tabsInOtherPanes(item.pane.id).length}<hr
                                        />{/if}
                                    <strong>Add tabs</strong>
                                    {#each availableTabs(item.pane.id) as tab (tab.id)}
                                        <button
                                            class="add-tab"
                                            onclick={closeMenuThen(() =>
                                                addWidget(tab.id, item.pane.id)
                                            )}
                                        >
                                            {tab.label}
                                        </button>
                                    {/each}
                                {/if}
                                {#if deletableSide}{#if item.pane.tabs.length || availableTabs(item.pane.id).length || tabsInOtherPanes(item.pane.id).length}<hr
                                        />{/if}
                                    <button
                                        class="delete-pane"
                                        aria-label={`Delete ${sideConfigs[deletableSide]?.label} pane`}
                                        onclick={() => deleteSidePane(deletableSide)}
                                    >
                                        Delete pane
                                    </button>
                                {/if}
                                {#if paneSplits && mainLayout.panes.length > 1}<hr />
                                    <button
                                        class="delete-pane"
                                        aria-label={`Delete pane ${layout.panes.indexOf(item) + 1}`}
                                        onclick={() => {
                                            root = deletePane(root, item.pane.id)
                                            if (selected) root = activateTab(root, selected)
                                        }}
                                    >
                                        Delete pane
                                    </button>
                                {/if}
                            {/if}
                        </div>
                    </div>{/if}
            </header>
            {#if !item.pane.tabs.length}<div class="empty">
                    {splittable ? 'Drag a tab here' : 'Add a tab from the pane menu'}
                </div>{/if}
        </section>
    {/snippet}
    {#each mainLayout.panes as item (item.pane.id)}{@render paneHeader(item)}{/each}
    {#each shownSides as id (id)}{@render paneHeader(sidePane(sides[id]))}{/each}
    {#each tabs as tab (tab.id)}
        {@const item = layout.panes.find((item) => item.pane.tabs.includes(tab.id))}
        {#if item}
            <div
                use:mountPane={paneTarget(item.pane.id)}
                class="panel"
                class:strip={item.strip}
                class:inactive={item.pane.active !== tab.id}
                class:drop-target={dropTarget === item.pane.id}
                role={item.strip ? 'region' : 'tabpanel'}
                id={`${instanceId}-panel-${encodeURIComponent(tab.id)}`}
                aria-label={item.strip ? tab.label : undefined}
                aria-labelledby={item.strip ? undefined : tabIdOf(tab.id)}
                aria-hidden={item.pane.active !== tab.id}
                inert={item.pane.active !== tab.id}
                tabindex="0"
                style:left={item.strip ? `calc(${item.x}% + var(--strip-gap))` : `${item.x}%`}
                style:top={item.strip
                    ? `calc(${item.y}% + ${item.yPx}px)`
                    : `calc(${item.y}% + ${item.yPx}px + var(--workspace-header-height))`}
                style:width={item.strip
                    ? `calc(${item.width}% - var(--strip-gap) - var(--strip-menu-width))`
                    : `${item.width}%`}
                style:height={item.strip
                    ? `${item.heightPx}px`
                    : `calc(${item.height}% + ${item.heightPx}px - var(--workspace-header-height))`}
                ondragover={(event) => dragOver(event, item.pane.id)}
                ondrop={(event) => drop(event, item.pane.id)}
            >
                {#if item.strip}<div bind:clientHeight={stripHeights[tab.id]}>
                        {@render children(tab.id, true, true)}
                    </div>{:else}{@render children(tab.id, item.pane.active === tab.id, false)}{/if}
            </div>
        {/if}
    {/each}
    {#if attentionPane}
        <div
            use:mountPane={paneTarget(attentionPane.pane.id)}
            class="attention-frame"
            aria-hidden="true"
            style={paneRect(attentionPane)}
        ></div>
    {/if}
    {#each layout.dividers as item (item.split.id)}
        {@const vertical = item.split.axis === 'vertical'}
        {@const line = dividerLine(item)}
        <div
            class="divider"
            class:vertical
            class:fixed-edge={!!item.fixedAt}
            role="separator"
            tabindex={item.fixedAt ? -1 : 0}
            aria-label={`${item.fixedAt ? 'Edge of' : 'Resize'} ${item.split.axis} split`}
            aria-orientation={item.split.axis}
            aria-valuemin={item.fixedAt ? undefined : minSplitRatio}
            aria-valuemax={item.fixedAt ? undefined : maxSplitRatio}
            aria-valuenow={item.fixedAt ? undefined : Math.round(item.split.ratio)}
            style:left={vertical ? `calc(${line.x}% - 4px)` : `${line.x}%`}
            style:top={`calc(${line.y}% + ${line.yPx - (vertical ? 0 : 4)}px)`}
            style:width={vertical ? '8px' : `${item.width}%`}
            style:height={vertical ? `calc(${item.height}% + ${item.heightPx}px)` : '8px'}
            onmousedown={(event) => startResize(event, item)}
            onpointerdown={(event) => {
                if (event.pointerType !== 'mouse') startResize(event, item)
            }}
            onpointermove={(event) => {
                if (event.pointerType !== 'mouse') moveResize(event)
            }}
            onpointerup={(event) => {
                if (event.pointerType !== 'mouse') endResize(event)
            }}
            onpointercancel={cancelResize}
            onlostpointercapture={cancelResize}
            onkeydown={(event) => resizeKeys(event, item)}
        ></div>
        <div
            class="divider-tools"
            class:column={vertical}
            style:left={`${vertical ? line.x : item.x + item.width / 2}%`}
            style:top={vertical
                ? `calc(${item.y + item.height / 2}% + ${item.yPx + item.heightPx / 2}px)`
                : `calc(${line.y}% + ${line.yPx}px)`}
        >
            <button
                title="Swap sides"
                aria-label={`Swap sides of ${item.split.axis} split`}
                onclick={() => (root = swapSplit(root, item.split.id))}
            >
                <svg
                    viewBox="0 0 20 20"
                    width="16"
                    height="16"
                    aria-hidden="true"
                    style:transform={vertical ? undefined : 'rotate(90deg)'}
                    ><path d="M3 6h14m-4-4 4 4-4 4M17 14H3m4-4-4 4 4 4"></path></svg
                >
            </button>
            {#if splittable}
                {@const obstacle = insertObstacle(item)}
                <button
                    title={obstacle ?? 'Insert a pane along this divider'}
                    aria-label={`Insert a pane along ${item.split.axis} split`}
                    disabled={!!obstacle}
                    onclick={() => (root = insertPane(root, dividerPlace(item)).root)}
                    ><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"
                        ><path d="M10 3v14M3 10h14"></path></svg
                    ></button
                >{/if}
        </div>
    {/each}
    {#each crossings.turnable as crossing, index (index)}
        {@const joinsVertical = crossing.joinedAxis === 'vertical'}
        <button
            class="crossing"
            class:shown={crossingShown(crossing.point)}
            style:left={`${crossing.point.x}px`}
            style:top={`${crossing.point.y}px`}
            title={`Run the ${crossing.joinedAxis} line straight through`}
            aria-label={`Run the ${crossing.joinedAxis} line straight through here`}
            onclick={(event) => runThrough(crossing, event.currentTarget)}
        >
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"
                ><path d={joinsVertical ? 'M2 10h16' : 'M10 2v16'} stroke-width="2.4"></path><path
                    d={joinsVertical ? 'M10 2v5M10 13v5' : 'M2 10h5M13 10h5'}
                ></path></svg
            >
        </button>
        <div
            class="joined-line"
            class:vertical={joinsVertical}
            style={joinedLineStyle(crossing)}
            aria-hidden="true"
        ></div>
    {/each}
    {#each crossings.blocked as { point, reason }, index (index)}
        <span
            class="crossing blocked"
            class:shown={crossingShown(point)}
            style:left={`${point.x}px`}
            style:top={`${point.y}px`}
            title={blockedReasons[reason]}
        ></span>
    {/each}
    {#each zones as zone (zone.key)}
        <div
            class="insert-zone"
            class:armed={armedZones.includes(zone)}
            style={zone.style}
            aria-hidden="true"
            ondragover={(event) => dragOverZone(event, zone)}
            ondragenter={(event) => dragOverZone(event, zone)}
            ondragleave={() => {
                if (insertTarget === zone.key) insertTarget = undefined
            }}
            ondrop={(event) => dropOnZone(event, zone)}
        ></div>
    {/each}
    {#if targetZone}<div
            class="insert-preview"
            style={paneRect(insertedRect(root, targetZone.place, stripHeight))}
            aria-hidden="true"
        ></div>{/if}
</div>

<style>
    .workspace {
        position: relative;
        flex: 1;
        min-width: 0;
        min-height: 160px;
        height: 100%;
        color: var(--workspace-text, #374151);
    }
    /* Fixed-pane parts mount outside .workspace, so they carry the header height themselves. */
    .pane,
    .panel {
        --workspace-header-height: 35px;
        --strip-gap: 8px;
        --strip-menu-width: 40px;
        position: absolute;
        box-sizing: border-box;
        min-width: 0;
        min-height: 0;
    }
    .pane {
        z-index: 1;
        display: flex;
        flex-direction: column;
    }
    header {
        height: var(--workspace-header-height);
        flex: none;
        display: flex;
        align-items: center;
        border-bottom: 1px solid var(--workspace-border, #d1d5db);
        box-sizing: border-box;
    }
    .tabs {
        display: flex;
        flex: 1;
        min-width: 0;
        gap: 24px;
        padding: 0 16px;
        overflow-x: auto;
        scrollbar-width: thin;
    }
    button {
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    [role='tab'] {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex: none;
        height: 34px;
        padding: 8px 0 6px;
        border: 0;
        border-bottom: 2px solid transparent;
        color: var(--workspace-inactive, #6b7280);
        font-size: 11px;
        font-weight: 650;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        white-space: nowrap;
    }
    [role='tab'][aria-selected='true'] {
        color: var(--workspace-text, #374151);
        border-bottom-color: var(--workspace-focus, #2563eb);
    }
    .tabs > [role='tab']:only-child {
        font-weight: 400;
        border-bottom-color: transparent;
    }
    button:hover:enabled {
        color: var(--workspace-text, #374151);
    }
    [role='tab'].insert-before {
        box-shadow: -2px 0 var(--workspace-focus, #2563eb);
    }
    .split-controls {
        display: flex;
        flex: none;
        padding: 0 8px;
        gap: 4px;
    }
    .split-button {
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
        border: 0;
        border-radius: 3px;
        color: var(--workspace-muted, #6b7280);
    }
    .split-button:hover:enabled {
        background: var(--workspace-hover, #0000000a);
    }
    .split-button:disabled {
        opacity: 0.25;
        cursor: default;
    }
    svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.4;
    }
    .panel {
        z-index: 2;
        overflow: hidden;
    }
    .panel.strip {
        z-index: 6;
        overflow: visible;
    }
    .strip > header {
        height: 100%;
        justify-content: flex-end;
        border-bottom: 0;
    }
    .divider.fixed-edge {
        z-index: 6;
        cursor: default;
    }
    .panel.inactive {
        visibility: hidden;
        pointer-events: none;
    }
    .pane.attention > header {
        background: var(--workspace-attention, #e9cc7a);
        border-bottom-color: var(--workspace-attention, #e9cc7a);
    }
    .pane.attention [role='tab'],
    .pane.attention .split-button {
        color: var(--workspace-attention-ink, #2a2110);
    }
    .pane.attention [role='tab'][aria-selected='true'] {
        border-bottom-color: transparent;
    }
    [role='tab'].attention:not([aria-selected='true']) {
        height: 24px;
        padding: 0 8px;
        border-radius: 3px;
        background: var(--workspace-attention, #e9cc7a);
        color: var(--workspace-attention-ink, #2a2110);
    }
    .attention-label {
        margin-left: -2px;
        font-size: 13px;
        font-weight: 800;
    }
    .attention-frame {
        position: absolute;
        box-sizing: border-box;
        z-index: 5;
        border: 2px solid var(--workspace-attention, #e9cc7a);
        border-top: 0;
        pointer-events: none;
    }
    .empty {
        flex: 1;
        display: grid;
        place-items: center;
        color: var(--workspace-muted, #6b7280);
        font-size: 13px;
    }
    .drop-target {
        outline: 2px dashed var(--workspace-focus, #2563eb);
        outline-offset: -4px;
    }
    .widget-menu {
        margin: 0;
        left: auto;
        width: 200px;
        box-sizing: border-box;
        overflow: auto;
        padding: 4px;
        border: 1px solid var(--workspace-border, #d1d5db);
        border-radius: 6px;
        background: var(--workspace-surface, #ffffff);
        color: var(--workspace-text, #374151);
    }
    .tab-option {
        padding: 2px 4px 6px;
        font-size: 12px;
    }
    .tab-option > span {
        display: block;
        margin-bottom: 3px;
    }
    .tab-choices {
        display: flex;
        padding: 2px;
        gap: 2px;
        border: 1px solid var(--workspace-border, #d1d5db);
        border-radius: 5px;
    }
    .widget-menu .tab-choices button {
        flex: 1 1 auto;
        justify-content: center;
        width: auto;
        padding: 2px 4px;
        border-radius: 3px;
        color: var(--workspace-muted, #6b7280);
        font-size: 11px;
        white-space: nowrap;
    }
    .widget-menu .tab-choices button[aria-pressed='true'] {
        background: color-mix(in srgb, var(--workspace-text, #374151) 18%, transparent);
        color: var(--workspace-text, #374151);
        font-weight: 600;
    }
    .existing-tab {
        position: relative;
        display: flex;
        align-items: center;
        gap: 4px;
        min-height: 26px;
        font-size: 12px;
        padding-left: 4px;
        border-radius: 3px;
        background: var(--workspace-surface, #ffffff);
    }
    .existing-tab .tab-label {
        flex: 1;
    }
    .existing-tab.reordering:not(.dragging) {
        transition: transform 120ms ease;
    }
    .existing-tab.dragging {
        z-index: 1;
        box-shadow: 0 2px 8px #00000040;
    }
    .widget-menu .reorder-tab {
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
        margin-left: -4px;
        padding: 0;
        border: 0;
        color: var(--workspace-muted, #6b7280);
        cursor: grab;
        touch-action: none;
    }
    .reorder-tab svg {
        stroke-width: 2.6;
        stroke-linecap: round;
    }
    .existing-tab.dragging .reorder-tab {
        cursor: grabbing;
    }
    .widget-menu .close-tab {
        width: 24px;
        height: 24px;
        padding: 0;
        display: grid;
        place-items: center;
        justify-content: center;
        gap: 0;
        flex: none;
    }
    .widget-menu .pane-actions {
        display: flex;
        gap: 2px;
    }
    .widget-menu .pane-actions button {
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
        padding: 2px;
        border-radius: 3px;
    }
    .widget-menu .pane-actions .split-side {
        fill: currentColor;
        fill-opacity: 0.3;
        stroke: none;
    }
    .widget-menu hr {
        border: 0;
        border-top: 1px solid var(--workspace-border, #d1d5db);
        margin: 6px 0 10px;
    }
    .widget-menu button:disabled {
        opacity: 0.35;
        cursor: default;
    }
    .widget-menu strong {
        display: block;
        margin: 0 4px 4px;
        font-size: 11px;
        font-weight: 600;
        color: var(--workspace-muted, #6b7280);
    }
    .widget-menu .add-tab,
    .widget-menu .delete-pane {
        min-height: 26px;
        padding: 4px;
        font-size: 12px;
    }
    .widget-menu .delete-pane,
    .widget-menu .delete-pane:hover:enabled {
        color: var(--workspace-danger, #dc2626);
    }
    .widget-menu button {
        display: flex;
        justify-content: space-between;
        gap: 24px;
        width: 100%;
        padding: 8px;
        border: 0;
        text-align: left;
    }
    .widget-menu button:hover {
        background: var(--workspace-hover, #0000000a);
    }
    .divider-tools {
        opacity: 0;
        pointer-events: none;
        position: absolute;
        z-index: 7;
        display: flex;
        transform: translate(-50%, -50%);
        border: 1px solid var(--workspace-border, #d1d5db);
        border-radius: 5px;
        background: var(--workspace-surface, #ffffff);
        color: var(--workspace-muted, #6b7280);
    }
    .divider-tools.column {
        flex-direction: column;
    }
    .divider-tools button {
        display: grid;
        place-items: center;
        width: 26px;
        height: 24px;
        padding: 0;
        border: 0;
    }
    .divider-tools button:disabled {
        opacity: 0.35;
        cursor: default;
    }
    .divider:hover + .divider-tools,
    .divider:focus + .divider-tools,
    .divider-tools:hover,
    .divider-tools:has(:focus-visible) {
        opacity: 1;
        pointer-events: auto;
    }
    .insert-zone {
        position: absolute;
        z-index: 8;
        pointer-events: none;
    }
    .insert-zone.armed {
        pointer-events: auto;
    }
    .insert-preview {
        position: absolute;
        z-index: 9;
        box-sizing: border-box;
        border: 2px dashed var(--workspace-focus, #2563eb);
        background: color-mix(in srgb, var(--workspace-focus, #2563eb) 22%, transparent);
        pointer-events: none;
    }
    .crossing {
        position: absolute;
        z-index: 7;
        display: grid;
        place-items: center;
        box-sizing: border-box;
        width: 24px;
        height: 24px;
        padding: 0;
        transform: translate(-50%, -50%);
        border: 1px solid var(--workspace-border, #d1d5db);
        border-radius: 50%;
        background: var(--workspace-surface, #ffffff);
        color: var(--workspace-muted, #6b7280);
        opacity: 0;
        pointer-events: none;
    }
    .crossing.shown,
    .crossing:focus-visible {
        opacity: 1;
        pointer-events: auto;
    }
    .crossing:hover {
        border-color: var(--workspace-focus, #2563eb);
    }
    .crossing.blocked {
        width: 12px;
        height: 12px;
        border-style: dashed;
        cursor: not-allowed;
    }
    .joined-line {
        display: none;
        position: absolute;
        z-index: 5;
        height: 2px;
        margin-top: -1px;
        background: var(--workspace-focus, #2563eb);
        pointer-events: none;
    }
    .joined-line.vertical {
        width: 2px;
        margin: 0 0 0 -1px;
    }
    .crossing:hover + .joined-line,
    .crossing:focus-visible + .joined-line {
        display: block;
    }
    .divider {
        position: absolute;
        z-index: 4;
        cursor: row-resize;
        touch-action: none;
    }
    .divider.vertical {
        cursor: col-resize;
    }
    .divider::after {
        content: '';
        position: absolute;
        top: 3px;
        left: 0;
        right: 0;
        height: 1px;
        background: var(--workspace-border, #d1d5db);
    }
    .divider.vertical::after {
        left: 3px;
        top: 0;
        bottom: 0;
        width: 1px;
        height: auto;
    }
    .divider:hover::after,
    .divider:focus-visible::after {
        background: var(--workspace-focus, #2563eb);
    }
    /* Chromium turns :focus-visible on at the first key press after a click. */
    button.pointer-focused:focus-visible {
        outline: none;
    }
    button:focus-visible,
    .divider:focus-visible {
        outline: 2px solid var(--workspace-focus, #2563eb);
        outline-offset: -2px;
    }
    .short-label {
        display: none;
    }
    .fixed .tabs {
        gap: 16px;
        padding-inline: 8px;
    }
    @media (width < 640px) {
        .has-short {
            display: none;
        }
        .short-label {
            display: inline;
        }
        .tabs {
            gap: 16px;
            padding-inline: 8px;
        }
    }
</style>
