<script lang="ts">
    import { onDestroy, onMount, untrack, type Snippet } from 'svelte'
    import type { Point, RectangleDimensions } from '@tabletop/common'
    import { wheelDeltaUnit } from '../utils/wheelDelta.js'
    import {
        scrollAncestorsWithFinger,
        scrollNearestAncestorWithFinger,
        type ScrollAxis
    } from '../utils/scrollChain.js'
    import { fling, fingerVelocity, type Fling } from '../utils/touchFling.js'
    import { findHistoryPanel } from './historyPanel.svelte.js'
    import { DoubleTapDetector, isInteractiveTarget } from '../utils/doubleTap.js'
    import { pointDistance } from '../utils/pointDistance.js'

    const DISCRETE_ZOOM_STEP = 0.15
    const OVERPAN_EASE_RELATIVE_ZOOM = 0.05
    const VIEW_ANIMATION_MS = 180
    // How long the view must stay still before content drawn at its view scale is redrawn.
    const RENDER_SCALE_SETTLE_MS = 250
    const RENDER_SCALE_TOLERANCE = 0.01
    const EPSILON = 0.001
    /** How far the page's share of a drag goes before its direction is judged. */
    const PAGE_AXIS_DISTANCE = 6
    /** A drag this many times longer along one axis than the other scrolls the page along that axis only. */
    const PAGE_AXIS_RATIO = 2
    const MOUSE_WHEEL_ZOOM_SENSITIVITY = 0.003
    const TRACKPAD_PINCH_ZOOM_SENSITIVITY = 0.006
    const PINCH_ZOOM_SENSITIVITY = 1
    const GESTURE_ZOOM_SENSITIVITY = 1.2

    type FocusRect = {
        x: number
        y: number
        width: number
        height: number
    }

    type FocusAlign = 'center' | 'top'

    type FocusOptions = {
        maxScale?: number
        padding?: number | { x: number; y: number }
        animate?: boolean
        /** Where the rect sits vertically when it is shorter than the viewport. */
        align?: FocusAlign
    }

    type FitOptions = {
        animate?: boolean
    }

    type RevealOptions = Omit<FocusOptions, 'maxScale' | 'align'>

    type FocusTarget = {
        rect: FocusRect
        maxScale: number
        paddingX: number
        paddingY: number
        animate: boolean
        align: FocusAlign
    }

    type PlacedView = {
        size: RectangleDimensions
        centerY: number
        expanded: boolean
    }

    type PanRange = {
        min: number
        max: number
    }

    type AxisMetrics = {
        range: PanRange
        overpanRange: PanRange
        /** How far gestures may pan where overpan is only for focusing. */
        gestureRange: PanRange
    }

    type ViewMetrics = {
        scale: number
        x: AxisMetrics
        y: AxisMetrics
    }

    type ViewChangeSource = 'programmatic' | 'gesture'

    let {
        children,
        overlay,
        toolbar,
        below,
        beside,
        expanded = $bindable(false),
        justify = 'center',
        controls = 'top-left',
        controlsYieldToTouch = false,
        expandable = false,
        allowFullscreenShortcut,
        maxScale = 1,
        maxFitScale = 1,
        centered = false,
        origin,
        insetTop = 0,
        coveredBottom = 0,
        overpan = 'none',
        gestureOverpanReach = 0,
        coverBelowScale,
        renderAtViewScale = false,
        onManualViewChange
    }: {
        children: Snippet
        overlay?: Snippet<[HTMLDivElement]>
        /**
         * The game's own panels round the board, inside full screen as well as out of it: `toolbar`
         * above and `below` under it, across the whole width, and `beside` at its right. The board
         * takes the room they leave, so a panel meant for full screen alone waits for `expanded`.
         */
        toolbar?: Snippet
        below?: Snippet
        beside?: Snippet
        /** Whether the board fills the screen; bind it to know, or to change it. */
        expanded?: boolean
        justify?: 'center' | 'left' | 'right'
        /** The corner of the board the zoom and full-screen controls lie in; `none` leaves them out. */
        controls: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'none'
        /**
         * Hides the zoom and full-screen controls while a finger or a pressed mouse button is on
         * the content, so what lies under them can be seen while the player is at the board.
         */
        controlsYieldToTouch?: boolean
        maxScale?: number
        /** The largest scale the content rests at when fitted, up to maxScale; zooming can still reach maxScale. */
        maxFitScale?: number
        /** Rest content lower than the view in the middle of it, as in full screen, not at its top. */
        centered?: boolean
        /**
         * Where the content's top left corner lies in the game's own coordinates, in content units.
         * On a board that grows or shrinks at its left or top, a view that is zoomed in then stays
         * on what it showed.
         */
        origin?: Point
        /** Screen pixels at the top kept clear when fitting, focusing and resting the content, for overlaid controls. */
        insetTop?: number
        /**
         * Screen pixels at the bottom that something in the overlay lies over for a while, such as a
         * sheet. The content stays as it is fitted, but at any scale it may be moved up until its
         * lower edge is clear of the cover, and it comes back down as the cover goes.
         */
        coveredBottom?: number
        overpan?: 'none' | 'focus' | 'x' | 'y' | 'both'
        /**
         * With focus overpan, how far into the view gestures may bring the content's edge, as a
         * fraction of the view; focusing still brings edges to the centre.
         */
        gestureOverpanReach?: number
        /** Rest at a cover fit instead when a contain fit would draw the content smaller than this scale. */
        coverBelowScale?: number
        /**
         * Draw the content at the scale it is shown, not at its own size: once the view settles the
         * content is laid out again with CSS zoom at that scale, and only gestures and animations
         * stretch it by transform until then. Its bitmaps and SVG then cost what is on screen, and
         * it stays sharp when zoomed in, at the price of a redraw after each zoom. The zoom is
         * published to the content as `--render-zoom` and its inverse as `--render-unzoom`, so a
         * part that must not be laid out again, such as HTML text, can take it back off.
         */
        renderAtViewScale?: boolean
        expandable?: boolean
        allowFullscreenShortcut?: () => boolean
        onManualViewChange?: () => void
    } = $props()

    let minScale = $state(1)
    let restScale = $state(1)
    let currentScale = $state(1)
    // The scale the content is laid out at by CSS zoom; the transform supplies the rest.
    let renderScale = 1
    let renderScaleTimer: ReturnType<typeof setTimeout> | undefined
    let zoomLevels = $state(0)

    let wrapperWidth = $state(0)
    let wrapperHeight = $state(0)

    let contentWidth = $state(0)
    let contentHeight = $state(0)

    let scroller: HTMLElement
    let viewport: HTMLDivElement | undefined = $state()
    let content: HTMLElement
    let measuredContent: HTMLElement

    let initialized = false
    let activeFocusTarget = $state<FocusTarget | null>(null)
    let viewAnimationFrame: number | undefined
    let viewRenderFrame: number | undefined
    let viewAnimationRequestId = 0
    // The animation that ends at the resting view, wherever that is by then.
    let fitRequestId: number | undefined
    let currentTranslateX = $state(0)
    let currentTranslateY = $state(0)
    // The cover the content may be moved clear of: at once what is there, and while it goes, what is left.
    let leavingCover = 0
    let coverFrame: number | undefined
    let placedOrigin: Point = { x: 0, y: 0 }
    let placedView: PlacedView = { size: { width: 0, height: 0 }, centerY: 0, expanded: false }
    let fullscreenLayer: HTMLDialogElement | undefined = $state()
    // Inline, out of reach of the rules games write for the dialogs of their own table.
    const layerBox = $derived(
        `max-width: none; max-height: none; margin: 0; padding: 0; border: 0; border-radius: 0; overflow: hidden; color: inherit; ${
            expanded
                ? 'position: fixed; inset: 0; width: auto; height: auto; background: var(--full-screen-background, rgb(0 0 0 / 0.8));'
                : 'position: relative; width: 100%; height: 100%; background: transparent;'
        }`
    )
    $effect(() => {
        if (!fullscreenLayer) return
        const focused = document.activeElement
        fullscreenLayer.close()
        if (!expanded) {
            fullscreenLayer.open = true
            return
        }
        // showModal() focuses the first control it finds unless told otherwise: a stray Space or
        // Enter would press it, and a board that shows what has focus would jump there.
        const holder = focused && fullscreenLayer.contains(focused) ? focused : scroller
        holder.toggleAttribute('autofocus', true)
        fullscreenLayer.showModal()
        holder.removeAttribute('autofocus')
    })
    let pinchDistance: number | null = null
    let pinchStartDistance: number | null = null
    let pinchStartScale: number | null = null
    let pinchAnchorContentPoint: Point | null = null
    let pinchLatestMidpoint: Point | null = null
    let pinchAnimationFrame: number | undefined
    let panLastClientPoint: Point | null = null
    let panLastTimestamp: number | null = null
    let panVelocityX = 0
    let panVelocityY = 0
    let panFling: Fling | undefined
    let scrollVelocityX = 0
    let scrollVelocityY = 0
    let scrollFling: Fling | undefined
    // Reversing a drag that has scrolled the page keeps scrolling the page.
    let handedOffAxes: Record<ScrollAxis, boolean> = { x: false, y: false }
    // A board that cannot pan passes the whole drag to the page. Keeping to the drag's main axis, as
    // native scrolling does, stops an upward drag from also moving the table sideways.
    let pageAxes: Record<ScrollAxis, boolean> | undefined
    let unjudgedPageDelta: Point = { x: 0, y: 0 }
    let gestureStartScale: number | null = null
    const doubleTap = new DoubleTapDetector()
    let mouseStartPoint: Point | null = null
    let mouseLastPoint: Point | null = null
    let mouseDragging = $state(false)
    // Whether a finger or a pressed mouse button is on the content.
    let contentHeld = $state(false)
    let suppressMouseClick = false
    let lastWheelTimestamp = 0
    let smoothWheelGesture = false

    function handleMouseDown(event: MouseEvent) {
        suppressMouseClick = false
        if (
            event.button !== 0 ||
            (event.target instanceof Element &&
                event.target.closest('input, textarea, select, [contenteditable="true"]'))
        )
            return
        event.preventDefault()
        mouseStartPoint = mouseLastPoint = { x: event.clientX, y: event.clientY }
        contentHeld = true
    }

    function handleMouseMove(event: MouseEvent) {
        if (!mouseStartPoint || !mouseLastPoint) return
        if (!(event.buttons & 1)) {
            endMouseDrag()
            return
        }
        if (
            !mouseDragging &&
            pointDistance({ x: event.clientX, y: event.clientY }, mouseStartPoint) < 5
        )
            return
        mouseDragging = true
        suppressMouseClick = true
        event.preventDefault()
        cancelViewAnimation()
        cancelPanInertia()
        cancelScrollInertia()
        clearActiveFocus()
        const next = clampTranslation(
            currentScale,
            currentTranslateX + event.clientX - mouseLastPoint.x,
            currentTranslateY + event.clientY - mouseLastPoint.y,
            'gesture'
        )
        mouseLastPoint = { x: event.clientX, y: event.clientY }
        notifyManualViewChange(currentScale, next.translateX, next.translateY)
        applyView(currentScale, next.translateX, next.translateY)
    }

    function endMouseDrag() {
        mouseStartPoint = mouseLastPoint = null
        mouseDragging = false
        contentHeld = false
    }

    function handleMouseClick(event: MouseEvent) {
        if (!suppressMouseClick || event.detail === 0) return
        suppressMouseClick = false
        event.preventDefault()
        event.stopImmediatePropagation()
    }

    function preventNativeDrag(event: DragEvent) {
        event.preventDefault()
    }

    $effect(() => {
        expanded
        wrapperWidth
        wrapperHeight
        insetTop
        coverBelowScale
        contentWidth
        contentHeight

        untrack(syncToDimensions)
    })

    $effect(() => {
        const { x, y } = origin ?? { x: 0, y: 0 }

        untrack(() => followOrigin({ x, y }))
    })

    $effect(() => {
        coveredBottom

        untrack(followCover)
    })

    function clamp(value: number, min: number, max: number) {
        return Math.min(max, Math.max(min, value))
    }

    function easeInOutCubic(t: number) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    }

    function normalizePadding(padding: FocusOptions['padding']) {
        return typeof padding === 'number' ? { x: padding, y: padding } : padding
    }

    function normalizeFocusTarget(rect: FocusRect, options: FocusOptions = {}): FocusTarget {
        const padding = normalizePadding(options.padding)

        return {
            rect,
            maxScale: options.maxScale ?? 1,
            paddingX: padding?.x ?? 0,
            paddingY: padding?.y ?? 0,
            animate: options.animate ?? false,
            align: options.align ?? 'center'
        }
    }

    function availableHeight() {
        return Math.max(1, wrapperHeight - insetTop)
    }

    function viewportCenterY() {
        return insetTop + availableHeight() / 2
    }

    function fitCap() {
        return Math.min(maxFitScale, maxScale)
    }

    function computeContainScale() {
        return Math.min(wrapperWidth / contentWidth, availableHeight() / contentHeight, fitCap())
    }

    function computeRestScale(containScale: number) {
        if (coverBelowScale === undefined || containScale >= coverBelowScale) {
            return containScale
        }

        return Math.min(
            Math.max(wrapperWidth / contentWidth, availableHeight() / contentHeight),
            fitCap()
        )
    }

    function updateDiscreteLevels(lowestScale: number) {
        zoomLevels =
            lowestScale === maxScale ? 0 : Math.floor((maxScale - lowestScale) / DISCRETE_ZOOM_STEP)
    }

    function clampScale(scale: number) {
        return clamp(scale, minScale, maxScale)
    }

    function getOffsetX(scaledWidth: number) {
        if (scaledWidth >= wrapperWidth) {
            return 0
        }

        switch (expanded ? 'center' : justify) {
            case 'left':
                return 0
            case 'right':
                return wrapperWidth - scaledWidth
            case 'center':
            default:
                return (wrapperWidth - scaledWidth) / 2
        }
    }

    function getMetrics(scale: number): ViewMetrics {
        const clampedScale = clampScale(scale)
        const scaledWidth = contentWidth * clampedScale
        const scaledHeight = contentHeight * clampedScale
        const defaultTranslateX = getOffsetX(scaledWidth)
        const defaultTranslateY =
            insetTop +
            (expanded || centered ? Math.max(0, (availableHeight() - scaledHeight) / 2) : 0)
        const rangeX =
            scaledWidth > wrapperWidth
                ? { min: wrapperWidth - scaledWidth, max: 0 }
                : { min: defaultTranslateX, max: defaultTranslateX }
        const rangeY =
            scaledHeight > availableHeight()
                ? { min: wrapperHeight - scaledHeight, max: insetTop }
                : { min: defaultTranslateY, max: defaultTranslateY }
        const clearOfCover = wrapperHeight - Math.max(coveredBottom, leavingCover) - scaledHeight
        rangeY.min = Math.min(rangeY.min, clearOfCover)
        const overpanFraction = getOverpanFraction(clampedScale)

        const gestureFraction = overpan === 'focus' ? overpanFraction : 0
        return {
            scale: clampedScale,
            x: {
                range: rangeX,
                overpanRange: getOverpanRange(
                    rangeX,
                    scaledWidth,
                    0,
                    wrapperWidth,
                    0.5,
                    overpanFraction
                ),
                gestureRange: getOverpanRange(
                    rangeX,
                    scaledWidth,
                    0,
                    wrapperWidth,
                    gestureOverpanReach,
                    gestureFraction
                )
            },
            y: {
                range: rangeY,
                overpanRange: getOverpanRange(
                    rangeY,
                    scaledHeight,
                    insetTop,
                    availableHeight(),
                    0.5,
                    overpanFraction
                ),
                gestureRange: getOverpanRange(
                    rangeY,
                    scaledHeight,
                    insetTop,
                    availableHeight(),
                    gestureOverpanReach,
                    gestureFraction
                )
            }
        }
    }

    function getOverpanFraction(scale: number) {
        return overpan === 'none'
            ? 0
            : clamp((scale / minScale - 1) / OVERPAN_EASE_RELATIVE_ZOOM, 0, 1)
    }

    // Overpan lets the content's edges come a reach of the view in from its own edges.
    function getOverpanRange(
        range: PanRange,
        scaledSize: number,
        viewportStart: number,
        viewportSize: number,
        reach: number,
        fraction: number
    ): PanRange {
        const near = viewportStart + reach * viewportSize
        const far = viewportStart + (1 - reach) * viewportSize
        return {
            min: range.min - fraction * Math.max(0, range.min - (far - scaledSize)),
            max: range.max + fraction * Math.max(0, near - range.max)
        }
    }

    function mayOverpanFreely(axis: ScrollAxis, source: ViewChangeSource) {
        return (
            source === 'programmatic' ||
            overpan === 'both' ||
            overpan === axis ||
            (expanded && overpan !== 'none')
        )
    }

    function getPanRange(
        target: AxisMetrics,
        current: AxisMetrics,
        currentTranslate: number,
        free: boolean
    ): PanRange {
        if (free) {
            return target.overpanRange
        }

        return {
            min: Math.max(
                target.overpanRange.min,
                target.gestureRange.min - Math.max(0, current.gestureRange.min - currentTranslate)
            ),
            max: Math.min(
                target.overpanRange.max,
                target.gestureRange.max + Math.max(0, currentTranslate - current.gestureRange.max)
            )
        }
    }

    function clampTranslation(
        scale: number,
        translateX: number,
        translateY: number,
        source: ViewChangeSource
    ) {
        const metrics = getMetrics(scale)
        const current = getMetrics(currentScale)
        const rangeX = getPanRange(
            metrics.x,
            current.x,
            currentTranslateX,
            mayOverpanFreely('x', source)
        )
        const rangeY = getPanRange(
            metrics.y,
            current.y,
            currentTranslateY,
            mayOverpanFreely('y', source)
        )

        return {
            metrics,
            translateX: clamp(translateX, rangeX.min, rangeX.max),
            translateY: clamp(translateY, rangeY.min, rangeY.max)
        }
    }

    function notifyManualViewChange(scale: number, translateX: number, translateY: number) {
        if (
            Math.abs(scale - currentScale) > EPSILON ||
            Math.abs(translateX - currentTranslateX) > EPSILON ||
            Math.abs(translateY - currentTranslateY) > EPSILON
        ) {
            onManualViewChange?.()
        }
    }

    function renderView() {
        if (viewRenderFrame !== undefined) {
            cancelAnimationFrame(viewRenderFrame)
            viewRenderFrame = undefined
        }
        if (content && contentWidth && contentHeight) {
            content.style.transform = `translate3d(${currentTranslateX}px, ${currentTranslateY}px, 0) scale(${currentScale / renderScale})`
            if (renderAtViewScale) scheduleRenderScale()
        }
    }

    function viewIsMoving() {
        return (
            pinchStartDistance !== null ||
            gestureStartScale !== null ||
            panLastClientPoint !== null ||
            mouseStartPoint !== null ||
            viewAnimationFrame !== undefined ||
            pinchAnimationFrame !== undefined ||
            panFling?.running ||
            scrollFling?.running ||
            performance.now() - lastWheelTimestamp < RENDER_SCALE_SETTLE_MS
        )
    }

    function scheduleRenderScale() {
        clearTimeout(renderScaleTimer)
        renderScaleTimer = setTimeout(() => {
            if (viewIsMoving()) scheduleRenderScale()
            else commitRenderScale()
        }, RENDER_SCALE_SETTLE_MS)
    }

    // A programmatic view change ends at a known moment, so it is redrawn at once instead of
    // waiting to see whether the view keeps moving.
    function settleProgrammaticView() {
        if (renderAtViewScale && !viewIsMoving()) commitRenderScale()
    }

    // Lays the content out again at the current scale, so the transform scales it by one.
    function commitRenderScale() {
        clearTimeout(renderScaleTimer)
        if (!renderAtViewScale || !measuredContent) return
        if (Math.abs(currentScale / renderScale - 1) < RENDER_SCALE_TOLERANCE) return
        renderScale = currentScale
        measuredContent.style.zoom = String(renderScale)
        measuredContent.style.setProperty('--render-zoom', String(renderScale))
        measuredContent.style.setProperty('--render-unzoom', String(1 / renderScale))
        renderView()
    }

    function applyView(scale: number, translateX: number, translateY: number, deferRender = false) {
        const {
            metrics,
            translateX: clampedTranslateX,
            translateY: clampedTranslateY
        } = clampTranslation(scale, translateX, translateY, 'programmatic')

        currentScale = metrics.scale
        currentTranslateX = clampedTranslateX
        currentTranslateY = clampedTranslateY

        if (deferRender) {
            viewRenderFrame ??= requestAnimationFrame(renderView)
        } else {
            renderView()
        }

        return {
            scale: metrics.scale,
            translateX: clampedTranslateX,
            translateY: clampedTranslateY,
            metrics
        }
    }

    function scrollAncestorBy(
        deltaX: number,
        deltaY: number,
        scrollAlong = scrollAncestorsWithFinger
    ) {
        if (expanded) return { movedX: 0, movedY: 0 }
        return {
            movedX: scrollAlong(scroller, 'x', deltaX),
            movedY: scrollAlong(scroller, 'y', deltaY)
        }
    }

    function getViewportCenterContentPoint(
        centerX = wrapperWidth / 2,
        centerY = viewportCenterY()
    ) {
        return {
            x: clamp((centerX - currentTranslateX) / currentScale, 0, contentWidth),
            y: clamp((centerY - currentTranslateY) / currentScale, 0, contentHeight)
        }
    }

    function getViewForContentPointAtViewportPoint(
        contentX: number,
        contentY: number,
        viewportX: number,
        viewportY: number,
        scale: number,
        source: ViewChangeSource
    ) {
        const targetScale = clampScale(scale)
        const { translateX, translateY } = clampTranslation(
            targetScale,
            viewportX - contentX * targetScale,
            viewportY - contentY * targetScale,
            source
        )
        return { scale: targetScale, translateX, translateY }
    }

    function getContentPointForClientPoint(clientX: number, clientY: number) {
        const rect = scroller.getBoundingClientRect()
        const viewportX = clientX - rect.left
        const viewportY = clientY - rect.top

        return {
            x: (viewportX - currentTranslateX) / currentScale,
            y: (viewportY - currentTranslateY) / currentScale
        }
    }

    function getViewForFocusTarget(target: FocusTarget) {
        const availableWidth = Math.max(1, wrapperWidth - target.paddingX * 2)
        const focusHeight = Math.max(1, availableHeight() - target.paddingY * 2)
        const scale = clampScale(
            Math.min(
                availableWidth / target.rect.width,
                focusHeight / target.rect.height,
                target.maxScale
            )
        )
        const centerX = target.rect.x + target.rect.width / 2
        const anchor =
            target.align === 'top'
                ? { contentY: target.rect.y, viewportY: insetTop + target.paddingY }
                : { contentY: target.rect.y + target.rect.height / 2, viewportY: viewportCenterY() }

        return getViewForContentPointAtViewportPoint(
            centerX,
            anchor.contentY,
            wrapperWidth / 2,
            anchor.viewportY,
            scale,
            'programmatic'
        )
    }

    function clearActiveFocus() {
        activeFocusTarget = null
    }

    function cancelViewAnimation() {
        viewAnimationRequestId += 1
        if (viewAnimationFrame) {
            cancelAnimationFrame(viewAnimationFrame)
            viewAnimationFrame = undefined
        }
    }

    function cancelPinchAnimation() {
        if (pinchAnimationFrame) {
            cancelAnimationFrame(pinchAnimationFrame)
            pinchAnimationFrame = undefined
        }
    }

    function cancelPanInertia() {
        panFling?.stop()
    }

    function cancelScrollInertia() {
        scrollFling?.stop()
    }

    function startPanInertia(stillMs: number) {
        cancelPanInertia()
        panFling = fling({ x: panVelocityX, y: panVelocityY }, stillMs, (offset) => {
            const nextView = clampTranslation(
                currentScale,
                currentTranslateX + offset.x,
                currentTranslateY + offset.y,
                'gesture'
            )
            const moved = {
                x: nextView.translateX - currentTranslateX,
                y: nextView.translateY - currentTranslateY
            }
            if (Math.abs(moved.x) > EPSILON || Math.abs(moved.y) > EPSILON) {
                applyView(currentScale, nextView.translateX, nextView.translateY)
            }
            return moved
        })
    }

    function startScrollInertia(stillMs: number) {
        cancelScrollInertia()
        scrollFling = fling(
            { x: scrollVelocityX, y: scrollVelocityY },
            stillMs,
            (offset) => {
                const movement = scrollAncestorBy(offset.x, offset.y)
                return { x: movement.movedX, y: movement.movedY }
            },
            window
        )
    }

    function isAtRest() {
        return initialized && Math.abs(currentScale - restScale) < EPSILON
    }

    // The size is read at once, as its observer tells only after the corner has moved.
    function followOrigin(next: Point) {
        const shift = { x: next.x - placedOrigin.x, y: next.y - placedOrigin.y }
        placedOrigin = next
        if (!initialized || isAtRest() || (shift.x === 0 && shift.y === 0)) return
        if (activeFocusTarget) {
            const { rect } = activeFocusTarget
            activeFocusTarget.rect = { ...rect, x: rect.x - shift.x, y: rect.y - shift.y }
        }
        contentWidth = measuredContent.clientWidth
        contentHeight = measuredContent.clientHeight
        applyView(
            currentScale,
            currentTranslateX + shift.x * currentScale,
            currentTranslateY + shift.y * currentScale
        )
    }

    function followCover() {
        cancelCoverFrame()
        const from = leavingCover
        const to = coveredBottom
        if (to >= from) {
            leavingCover = to
            return
        }

        const startedAt = performance.now()
        const step = (now: number) => {
            const elapsed = clamp((now - startedAt) / VIEW_ANIMATION_MS, 0, 1)
            leavingCover = from + (to - from) * easeInOutCubic(elapsed)
            applyView(currentScale, currentTranslateX, currentTranslateY)
            coverFrame = elapsed < 1 ? requestAnimationFrame(step) : undefined
        }
        coverFrame = requestAnimationFrame(step)
    }

    function cancelCoverFrame() {
        if (coverFrame !== undefined) cancelAnimationFrame(coverFrame)
        coverFrame = undefined
    }

    function animateViewTo(targetScale: number, targetLeft: number, targetTop: number) {
        if (!content) {
            return
        }

        cancelViewAnimation()
        const requestId = viewAnimationRequestId
        const startScale = currentScale
        const startLeft = currentTranslateX
        const startTop = currentTranslateY
        let startedAt: number | null = null

        const step = (now: number) => {
            if (requestId !== viewAnimationRequestId || !content) {
                viewAnimationFrame = undefined
                return
            }

            if (startedAt === null) {
                startedAt = now
            }

            const elapsed = Math.min(1, (now - startedAt) / VIEW_ANIMATION_MS)
            const eased = easeInOutCubic(elapsed)
            const nextScale = startScale + (targetScale - startScale) * eased
            const nextLeft = startLeft + (targetLeft - startLeft) * eased
            const nextTop = startTop + (targetTop - startTop) * eased
            applyView(nextScale, nextLeft, nextTop)

            if (elapsed < 1) {
                viewAnimationFrame = requestAnimationFrame(step)
                return
            }

            applyView(targetScale, targetLeft, targetTop)
            viewAnimationFrame = undefined
            settleProgrammaticView()
        }

        viewAnimationFrame = requestAnimationFrame(step)
    }

    function zoomToScaleKeepingCenter(scale: number, animate = false, deferRender = false) {
        if (!scroller || !contentWidth || !contentHeight) {
            return
        }

        const targetScale = clampScale(scale)
        const centerPoint = initialized
            ? getViewportCenterContentPoint()
            : { x: contentWidth / 2, y: contentHeight / 2 }

        zoomToScaleKeepingContentPoint(
            centerPoint.x,
            centerPoint.y,
            targetScale,
            animate,
            deferRender
        )
    }

    function zoomToScaleKeepingContentPoint(
        contentX: number,
        contentY: number,
        scale: number,
        animate = false,
        deferRender = false
    ) {
        if (!contentWidth || !contentHeight) {
            return
        }

        clearActiveFocus()
        const targetView = getViewForContentPointAtViewportPoint(
            contentX,
            contentY,
            wrapperWidth / 2,
            viewportCenterY(),
            scale,
            'gesture'
        )

        notifyManualViewChange(targetView.scale, targetView.translateX, targetView.translateY)

        if (animate) {
            animateViewTo(targetView.scale, targetView.translateX, targetView.translateY)
            return
        }

        cancelViewAnimation()
        applyView(targetView.scale, targetView.translateX, targetView.translateY, deferRender)
    }

    function syncToDimensions() {
        if (!wrapperWidth || !wrapperHeight || !contentWidth || !contentHeight) {
            return
        }

        const nextMinScale = computeContainScale()
        const nextRestScale = computeRestScale(nextMinScale)
        const wasAtRestScale = isAtRest()
        const isFitting =
            viewAnimationFrame !== undefined && fitRequestId === viewAnimationRequestId
        const previousView = placedView
        const centerPoint = initialized
            ? getViewportCenterContentPoint(previousView.size.width / 2, previousView.centerY)
            : { x: contentWidth / 2, y: contentHeight / 2 }
        const size = viewSize()
        const resized = initialized && !sameSize(size, previousView.size)
        if (resized || !initialized) {
            placedView = { size, centerY: viewportCenterY(), expanded }
        }

        minScale = nextMinScale
        restScale = nextRestScale
        updateDiscreteLevels(nextMinScale)

        if (isFitting) {
            fitToContent({ animate: true })
            return
        }

        if (activeFocusTarget) {
            const targetView = getViewForFocusTarget(activeFocusTarget)
            if (viewAnimationFrame !== undefined) {
                animateViewTo(targetView.scale, targetView.translateX, targetView.translateY)
            } else {
                applyView(targetView.scale, targetView.translateX, targetView.translateY)
            }
            if (!initialized) commitRenderScale()
            initialized = true
            return
        }

        const targetScale =
            !initialized || wasAtRestScale
                ? nextRestScale
                : clampScale(resized ? scaleKeepingShownArea(previousView, size) : currentScale)
        const targetView = getViewForContentPointAtViewportPoint(
            centerPoint.x,
            centerPoint.y,
            wrapperWidth / 2,
            viewportCenterY(),
            targetScale,
            'gesture'
        )

        cancelViewAnimation()
        applyView(targetView.scale, targetView.translateX, targetView.translateY)
        // The first fit is drawn at its scale at once, before the content is ever painted larger.
        if (!initialized) commitRenderScale()
        initialized = true
    }

    function viewSize(): RectangleDimensions {
        return { width: wrapperWidth, height: availableHeight() }
    }

    function sameSize(a: RectangleDimensions, b: RectangleDimensions) {
        return Math.abs(a.width - b.width) < EPSILON && Math.abs(a.height - b.height) < EPSILON
    }

    // Only entering or leaving full screen refits, so a phone's toolbar showing and hiding never drifts the zoom.
    function scaleKeepingShownArea(previousView: PlacedView, size: RectangleDimensions) {
        if (previousView.expanded === expanded) return currentScale
        return (
            currentScale *
            Math.min(
                1,
                size.width / previousView.size.width,
                size.height / previousView.size.height
            )
        )
    }

    function getDiscreteScaleStep() {
        if (zoomLevels <= 0) {
            return 0
        }

        return (maxScale - minScale) / zoomLevels
    }

    function getNextDiscreteScale(direction: 'in' | 'out') {
        const step = getDiscreteScaleStep()
        if (step <= 0) {
            return null
        }

        const rawPosition = (currentScale - minScale) / step
        const nearest = Math.round(rawPosition)
        const isOnDiscrete = Math.abs(rawPosition - nearest) < EPSILON

        if (direction === 'in') {
            const index = isOnDiscrete ? nearest + 1 : Math.ceil(rawPosition)
            return index <= zoomLevels ? minScale + step * index : null
        }

        const index = isOnDiscrete ? nearest - 1 : Math.floor(rawPosition)
        return index >= 0 ? minScale + step * index : null
    }

    const canZoomIn = $derived(getNextDiscreteScale('in') !== null)
    const canZoomOut = $derived(getNextDiscreteScale('out') !== null)

    function zoomIn() {
        const targetScale = getNextDiscreteScale('in')
        if (targetScale === null) {
            return
        }

        zoomToScaleKeepingCenter(targetScale, true)
    }

    function zoomOut() {
        const targetScale = getNextDiscreteScale('out')
        if (targetScale === null) {
            return
        }

        zoomToScaleKeepingCenter(targetScale, true)
    }

    export function isVisible() {
        return (
            !!viewport &&
            viewport.getBoundingClientRect().width > 0 &&
            getComputedStyle(viewport).visibility === 'visible'
        )
    }

    function handleFullscreenKey(event: KeyboardEvent) {
        if (event.defaultPrevented || event.repeat) return
        if (event.key === 'Escape' && expanded) {
            event.preventDefault()
            collapse()
            return
        }
        if (
            event.key.toLowerCase() !== 'f' ||
            !expandable ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            !isVisible() ||
            (allowFullscreenShortcut && !allowFullscreenShortcut())
        )
            return
        const target = event.target
        if (
            target instanceof HTMLElement &&
            (target.isContentEditable ||
                target.closest('input, textarea, select, [role="textbox"]'))
        )
            return
        event.preventDefault()
        toggleExpanded()
    }

    export function expand() {
        expanded = true
    }

    export function collapse() {
        expanded = false
    }

    export function toggleExpanded() {
        expanded = !expanded
    }

    /** The scale the content is drawn at, as reactive state: a derivation or template that reads it follows every fit, focus, zoom and resize. */
    export function viewScale() {
        return currentScale
    }

    /** Whether the content is drawn at the smallest scale it can be zoomed out to, as reactive state. */
    export function isZoomedOut() {
        return currentScale <= minScale + EPSILON
    }

    /** The part of the content's plane in view below insetTop, in content units, as reactive state. It reaches past the content where the view does. */
    export function viewRect(): FocusRect {
        return {
            x: -currentTranslateX / currentScale,
            y: (insetTop - currentTranslateY) / currentScale,
            width: wrapperWidth / currentScale,
            height: availableHeight() / currentScale
        }
    }

    export function captureView() {
        const scale = currentScale
        const rect = viewRect()
        return (options: FitOptions = {}) =>
            focusRect(rect, { maxScale: scale, padding: 0, animate: options.animate })
    }

    export function fitToContent(options: FitOptions = {}) {
        clearActiveFocus()

        if (!contentWidth || !contentHeight) {
            return
        }

        const targetView = getViewForContentPointAtViewportPoint(
            contentWidth / 2,
            contentHeight / 2,
            wrapperWidth / 2,
            viewportCenterY(),
            restScale,
            'programmatic'
        )

        showProgrammaticView(targetView, options.animate)
        if (options.animate) fitRequestId = viewAnimationRequestId
    }

    export function focusRect(rect: FocusRect, options: FocusOptions = {}) {
        const target = normalizeFocusTarget(rect, options)
        activeFocusTarget = target

        if (!contentWidth || !contentHeight) {
            return
        }

        showProgrammaticView(getViewForFocusTarget(target), target.animate)
    }

    export function revealRect(rect: FocusRect, options: RevealOptions = {}) {
        clearActiveFocus()

        if (!contentWidth || !contentHeight) {
            return
        }

        const padding = normalizePadding(options.padding) ?? { x: 0, y: 0 }
        const translateX = revealTranslation(
            rect.x * currentScale + currentTranslateX,
            rect.width * currentScale,
            padding.x,
            wrapperWidth - padding.x
        )
        const translateY = revealTranslation(
            rect.y * currentScale + currentTranslateY,
            rect.height * currentScale,
            insetTop + padding.y,
            wrapperHeight - padding.y
        )
        const { translateX: revealedX, translateY: revealedY } = clampTranslation(
            currentScale,
            currentTranslateX + translateX,
            currentTranslateY + translateY,
            'programmatic'
        )
        showProgrammaticView(
            { scale: currentScale, translateX: revealedX, translateY: revealedY },
            options.animate
        )
    }

    function showProgrammaticView(
        view: { scale: number; translateX: number; translateY: number },
        animate = false
    ) {
        if (animate) {
            animateViewTo(view.scale, view.translateX, view.translateY)
            return
        }

        cancelViewAnimation()
        applyView(view.scale, view.translateX, view.translateY)
        settleProgrammaticView()
    }

    function revealTranslation(start: number, size: number, min: number, max: number) {
        if (size > max - min) return (min + max) / 2 - (start + size / 2)
        if (start < min) return min - start
        if (start + size > max) return max - (start + size)
        return 0
    }

    function getTouchDistance(touches: TouchList) {
        const first = touches[0]
        const second = touches[1]
        return pointDistance(
            { x: first.clientX, y: first.clientY },
            { x: second.clientX, y: second.clientY }
        )
    }

    function getTouchMidpoint(touches: TouchList) {
        const first = touches[0]
        const second = touches[1]
        return {
            x: (first.clientX + second.clientX) / 2,
            y: (first.clientY + second.clientY) / 2
        }
    }

    function queuePinchUpdate() {
        if (pinchAnimationFrame || pinchStartDistance === null || pinchStartScale === null) {
            return
        }

        pinchAnimationFrame = requestAnimationFrame(() => {
            pinchAnimationFrame = undefined

            if (
                !scroller ||
                !contentWidth ||
                !contentHeight ||
                pinchStartDistance === null ||
                pinchStartScale === null ||
                pinchDistance === null ||
                pinchLatestMidpoint === null ||
                pinchAnchorContentPoint === null
            ) {
                return
            }

            if (pinchStartDistance <= 0) {
                return
            }

            const targetScale =
                pinchStartScale *
                Math.pow(pinchDistance / pinchStartDistance, PINCH_ZOOM_SENSITIVITY)
            const rect = scroller.getBoundingClientRect()
            const viewportX = pinchLatestMidpoint.x - rect.left
            const viewportY = pinchLatestMidpoint.y - rect.top
            const targetView = getViewForContentPointAtViewportPoint(
                pinchAnchorContentPoint.x,
                pinchAnchorContentPoint.y,
                viewportX,
                viewportY,
                targetScale,
                'gesture'
            )

            cancelViewAnimation()
            clearActiveFocus()
            notifyManualViewChange(targetView.scale, targetView.translateX, targetView.translateY)
            applyView(targetView.scale, targetView.translateX, targetView.translateY)
        })
    }

    function handleTouchStart(event: TouchEvent) {
        contentHeld = true
        const stopsFling = !!panFling?.running || scrollFling?.stoppedBy === event
        if (event.touches.length !== 1) doubleTap.reset()

        if (event.touches.length === 2) {
            cancelViewAnimation()
            cancelPinchAnimation()
            cancelPanInertia()
            cancelScrollInertia()
            panLastClientPoint = null
            panLastTimestamp = null
            panVelocityX = 0
            panVelocityY = 0
            scrollVelocityX = 0
            scrollVelocityY = 0
            handedOffAxes = { x: false, y: false }
            resetPageAxes()
            const midpoint = getTouchMidpoint(event.touches)
            pinchDistance = getTouchDistance(event.touches)
            pinchStartDistance = pinchDistance
            pinchStartScale = currentScale
            pinchLatestMidpoint = midpoint
            pinchAnchorContentPoint = getContentPointForClientPoint(midpoint.x, midpoint.y)
            return
        }

        if (event.touches.length === 1) {
            cancelViewAnimation()
            cancelPinchAnimation()
            cancelPanInertia()
            cancelScrollInertia()
            panLastClientPoint = {
                x: event.touches[0].clientX,
                y: event.touches[0].clientY
            }
            panLastTimestamp = event.timeStamp
            panVelocityX = 0
            panVelocityY = 0
            scrollVelocityX = 0
            scrollVelocityY = 0
            handedOffAxes = { x: false, y: false }
            resetPageAxes()
            if (expandable && !stopsFling && !isInteractiveTarget(event.target, scroller))
                doubleTap.begin(panLastClientPoint, event.timeStamp)
            else doubleTap.reset()
        }
    }

    function handleTouchMove(event: TouchEvent) {
        if (event.touches.length === 2 && pinchDistance !== null) {
            event.preventDefault()
            pinchDistance = getTouchDistance(event.touches)
            pinchLatestMidpoint = getTouchMidpoint(event.touches)
            queuePinchUpdate()
            return
        }

        if (event.touches.length !== 1 || !panLastClientPoint) {
            return
        }

        event.preventDefault()
        const touch = event.touches[0]
        const nextPoint = { x: touch.clientX, y: touch.clientY }
        doubleTap.move(nextPoint)
        const deltaX = nextPoint.x - panLastClientPoint.x
        const deltaY = nextPoint.y - panLastClientPoint.y
        const deltaMs =
            panLastTimestamp === null ? 16 : Math.max(1, event.timeStamp - panLastTimestamp)
        panLastClientPoint = nextPoint
        panLastTimestamp = event.timeStamp
        const nextView = clampTranslation(
            currentScale,
            currentTranslateX + (handedOffAxes.x ? 0 : deltaX),
            currentTranslateY + (handedOffAxes.y ? 0 : deltaY),
            'gesture'
        )
        const consumedPanDeltaX = nextView.translateX - currentTranslateX
        const consumedPanDeltaY = nextView.translateY - currentTranslateY
        const didPanX = Math.abs(consumedPanDeltaX) > EPSILON
        const didPanY = Math.abs(consumedPanDeltaY) > EPSILON

        if (didPanX || didPanY) {
            cancelViewAnimation()
            clearActiveFocus()
            notifyManualViewChange(currentScale, nextView.translateX, nextView.translateY)
            applyView(currentScale, nextView.translateX, nextView.translateY)
        }

        panVelocityX = didPanX ? fingerVelocity(panVelocityX, consumedPanDeltaX, deltaMs) : 0
        panVelocityY = didPanY ? fingerVelocity(panVelocityY, consumedPanDeltaY, deltaMs) : 0

        const axes = judgePageAxes(deltaX - consumedPanDeltaX, deltaY - consumedPanDeltaY)
        if (!axes) {
            scrollVelocityX = 0
            scrollVelocityY = 0
            return
        }
        const residualScrollDeltaX = axes.x ? deltaX - consumedPanDeltaX : 0
        const residualScrollDeltaY = axes.y ? deltaY - consumedPanDeltaY : 0
        const heldX = axes.x ? unjudgedPageDelta.x : 0
        const heldY = axes.y ? unjudgedPageDelta.y : 0
        unjudgedPageDelta = { x: 0, y: 0 }
        const shouldScrollX = Math.abs(residualScrollDeltaX + heldX) > EPSILON
        const shouldScrollY = Math.abs(residualScrollDeltaY + heldY) > EPSILON

        if (!shouldScrollX && !shouldScrollY) {
            scrollVelocityX = 0
            scrollVelocityY = 0
            return
        }

        const movement = scrollAncestorBy(
            residualScrollDeltaX + heldX,
            residualScrollDeltaY + heldY
        )
        const didScrollX = Math.abs(movement.movedX) > EPSILON
        const didScrollY = Math.abs(movement.movedY) > EPSILON
        if (didScrollX) handedOffAxes.x = true
        if (didScrollY) handedOffAxes.y = true

        if (!didScrollX && !didScrollY) {
            scrollVelocityX = 0
            scrollVelocityY = 0
            return
        }

        scrollVelocityX = didScrollX
            ? fingerVelocity(scrollVelocityX, residualScrollDeltaX, deltaMs)
            : 0
        scrollVelocityY = didScrollY
            ? fingerVelocity(scrollVelocityY, residualScrollDeltaY, deltaMs)
            : 0
    }

    function resetPageAxes() {
        pageAxes = undefined
        unjudgedPageDelta = { x: 0, y: 0 }
    }

    /**
     * Judges the drag by what the board could not pan, so a drag that pans the map and then meets its
     * edge hands on the way it is heading there. The page's share is held back until it is judged.
     */
    function judgePageAxes(pageDeltaX: number, pageDeltaY: number) {
        if (pageAxes) return pageAxes
        const held = { x: unjudgedPageDelta.x + pageDeltaX, y: unjudgedPageDelta.y + pageDeltaY }
        const distanceX = Math.abs(held.x)
        const distanceY = Math.abs(held.y)
        if (Math.max(distanceX, distanceY) < PAGE_AXIS_DISTANCE) {
            unjudgedPageDelta = held
            return undefined
        }
        pageAxes = {
            x: distanceX * PAGE_AXIS_RATIO > distanceY,
            y: distanceY * PAGE_AXIS_RATIO > distanceX
        }
        return pageAxes
    }

    function clearPinchState() {
        pinchDistance = null
        pinchStartDistance = null
        pinchStartScale = null
        pinchAnchorContentPoint = null
        pinchLatestMidpoint = null
        cancelPinchAnimation()
    }

    function handleTouchEnd(event: TouchEvent) {
        contentHeld = event.touches.length > 0
        if (event.touches.length < 2) {
            clearPinchState()
        }

        if (event.touches.length === 1) {
            panLastClientPoint = {
                x: event.touches[0].clientX,
                y: event.touches[0].clientY
            }
            panLastTimestamp = event.timeStamp
            resetPageAxes()
            return
        }

        const stillMs = event.timeStamp - (panLastTimestamp ?? event.timeStamp)
        if (panLastClientPoint) startPanInertia(stillMs)
        startScrollInertia(stillMs)
        panLastClientPoint = null
        panLastTimestamp = null
        if (doubleTap.endCompletesDoubleTap(event.timeStamp)) {
            event.preventDefault()
            toggleExpanded()
        }
    }

    function handleTouchCancel() {
        contentHeld = false
        doubleTap.reset()
        clearPinchState()
        panLastClientPoint = null
        panLastTimestamp = null
    }

    function handleWheel(event: WheelEvent) {
        if (!contentWidth || !contentHeight) {
            return
        }

        event.preventDefault()
        cancelViewAnimation()
        cancelPanInertia()
        cancelScrollInertia()
        clearActiveFocus()
        const unit = wheelDeltaUnit(event, wrapperHeight)
        if (!event.ctrlKey) {
            if (event.timeStamp - lastWheelTimestamp > 250) smoothWheelGesture = false
            lastWheelTimestamp = event.timeStamp
            const smoothDelta =
                event.deltaMode === WheelEvent.DOM_DELTA_PIXEL &&
                (event.deltaX !== 0 ||
                    Math.abs(event.deltaY) < 50 ||
                    !Number.isInteger(event.deltaY))
            smoothWheelGesture ||= smoothDelta
            if (smoothWheelGesture) {
                const deltaX = -event.deltaX * unit
                const deltaY = -event.deltaY * unit
                const next = clampTranslation(
                    currentScale,
                    currentTranslateX + deltaX,
                    currentTranslateY + deltaY,
                    'gesture'
                )
                const residualX = deltaX - (next.translateX - currentTranslateX)
                const residualY = deltaY - (next.translateY - currentTranslateY)
                notifyManualViewChange(currentScale, next.translateX, next.translateY)
                applyView(currentScale, next.translateX, next.translateY, true)
                if (Math.abs(residualX) > EPSILON || Math.abs(residualY) > EPSILON) {
                    scrollAncestorBy(residualX, residualY, scrollNearestAncestorWithFinger)
                }
                return
            }
        }
        const sensitivity = event.ctrlKey
            ? TRACKPAD_PINCH_ZOOM_SENSITIVITY
            : MOUSE_WHEEL_ZOOM_SENSITIVITY
        const nextScale = currentScale * Math.exp(-event.deltaY * unit * sensitivity)
        const contentPoint = getContentPointForClientPoint(event.clientX, event.clientY)
        const rect = scroller.getBoundingClientRect()
        const targetView = getViewForContentPointAtViewportPoint(
            contentPoint.x,
            contentPoint.y,
            event.clientX - rect.left,
            event.clientY - rect.top,
            nextScale,
            'gesture'
        )
        notifyManualViewChange(targetView.scale, targetView.translateX, targetView.translateY)
        applyView(targetView.scale, targetView.translateX, targetView.translateY, true)
    }

    function handleGestureStart(event: Event) {
        if (pinchDistance !== null) {
            return
        }

        if (!('scale' in event) || typeof event.scale !== 'number') {
            return
        }

        event.preventDefault()
        cancelViewAnimation()
        gestureStartScale = currentScale
    }

    function handleGestureChange(event: Event) {
        if (pinchDistance !== null) {
            return
        }

        if (!('scale' in event) || typeof event.scale !== 'number' || gestureStartScale === null) {
            return
        }

        event.preventDefault()
        zoomToScaleKeepingCenter(
            gestureStartScale * Math.pow(event.scale, GESTURE_ZOOM_SENSITIVITY),
            false,
            true
        )
    }

    function handleGestureEnd() {
        gestureStartScale = null
    }

    const historyPanel = findHistoryPanel()
    onMount(() => historyPanel?.coverWith(() => (expanded = false)))

    onDestroy(() => {
        expanded = false
        if (viewRenderFrame !== undefined) cancelAnimationFrame(viewRenderFrame)
        clearTimeout(renderScaleTimer)
        cancelViewAnimation()
        cancelCoverFrame()
        cancelPinchAnimation()
        cancelPanInertia()
        cancelScrollInertia()
    })

    onMount(() => {
        if (!scroller) {
            return
        }

        const touchStartListener = (event: TouchEvent) => handleTouchStart(event)
        const touchMoveListener = (event: TouchEvent) => handleTouchMove(event)
        const touchEndListener = (event: TouchEvent) => handleTouchEnd(event)
        const touchCancelListener = () => handleTouchCancel()
        const gestureStartListener = (event: Event) => handleGestureStart(event)
        const gestureChangeListener = (event: Event) => handleGestureChange(event)
        const gestureEndListener = () => handleGestureEnd()

        scroller.addEventListener('mousedown', handleMouseDown)
        scroller.addEventListener('click', handleMouseClick, true)
        scroller.addEventListener('dragstart', preventNativeDrag)
        window.addEventListener('mousemove', handleMouseMove)
        window.addEventListener('mouseup', endMouseDrag)
        window.addEventListener('blur', endMouseDrag)
        scroller.addEventListener('touchstart', touchStartListener, { passive: false })
        scroller.addEventListener('touchmove', touchMoveListener, { passive: false })
        scroller.addEventListener('touchend', touchEndListener, { passive: false })
        scroller.addEventListener('touchcancel', touchCancelListener, { passive: false })
        scroller.addEventListener('gesturestart', gestureStartListener, { passive: false })
        scroller.addEventListener('gesturechange', gestureChangeListener, { passive: false })
        scroller.addEventListener('gestureend', gestureEndListener)

        return () => {
            scroller?.removeEventListener('mousedown', handleMouseDown)
            scroller?.removeEventListener('click', handleMouseClick, true)
            scroller?.removeEventListener('dragstart', preventNativeDrag)
            window.removeEventListener('mousemove', handleMouseMove)
            window.removeEventListener('mouseup', endMouseDrag)
            window.removeEventListener('blur', endMouseDrag)
            scroller?.removeEventListener('touchstart', touchStartListener)
            scroller?.removeEventListener('touchmove', touchMoveListener)
            scroller?.removeEventListener('touchend', touchEndListener)
            scroller?.removeEventListener('touchcancel', touchCancelListener)
            scroller?.removeEventListener('gesturestart', gestureStartListener)
            scroller?.removeEventListener('gesturechange', gestureChangeListener)
            scroller?.removeEventListener('gestureend', gestureEndListener)
        }
    })
</script>

<svelte:window onkeydown={handleFullscreenKey} />

<dialog
    bind:this={fullscreenLayer}
    role={expanded ? 'dialog' : 'presentation'}
    aria-label={expanded ? 'Full screen view' : undefined}
    oncancel={(event) => {
        event.preventDefault()
        collapse()
    }}
    onkeydown={(event) => {
        if (!expanded) return
        handleFullscreenKey(event)
        event.stopPropagation()
    }}
    class:full-screen={expanded}
    style={layerBox}
>
    {#if toolbar}<div class="toolbar">{@render toolbar()}</div>{/if}
    <!-- Clipped, never scrollable: focusing content, as showModal() does, would scroll a hidden-overflow
         surface and shift the view without its transform knowing. -->
    <div
        bind:this={scroller}
        class="scaling-surface"
        tabindex="-1"
        style:cursor={mouseDragging ? 'grabbing' : 'grab'}
        onwheel={handleWheel}
    >
        <div
            bind:this={viewport}
            bind:clientWidth={wrapperWidth}
            bind:clientHeight={wrapperHeight}
            class="relative w-full h-full"
        >
            <div
                bind:this={content}
                class="absolute top-0 left-0 box-border"
                style="transform-origin: top left;"
            >
                <div
                    bind:this={measuredContent}
                    bind:clientWidth={contentWidth}
                    bind:clientHeight={contentHeight}
                    class="inline-block box-border"
                >
                    {@render children()}
                </div>
            </div>
            <!-- Always present, so an overlay appearing never takes :last-child from the content:
                 WebKit restyles the whole board when it does. -->
            <div style="display: contents">
                {#if viewport && overlay}{@render overlay(viewport)}{/if}
            </div>
        </div>
    </div>
    {#if beside}<div class="beside">{@render beside()}</div>{/if}
    {#if below}<div class="below">{@render below()}</div>{/if}
    {#if controls !== 'none'}
        <div class="controls-corner {controls}">
            <div
                class="zoom-controls"
                style:visibility={controlsYieldToTouch && contentHeld ? 'hidden' : undefined}
            >
                <button aria-label="Zoom in" class:off={!canZoomIn} onclick={() => zoomIn()}>
                    {@render icon(
                        'm21 21-3.5-3.5M10 7v6m-3-3h6m4 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z'
                    )}
                </button>
                <button aria-label="Zoom out" class:off={!canZoomOut} onclick={() => zoomOut()}>
                    {@render icon('m21 21-3.5-3.5M7 10h6m4 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z')}
                </button>
                {#if expandable}
                    <button
                        aria-label={expanded ? 'Exit full screen' : 'Enter full screen'}
                        onclick={() => toggleExpanded()}
                    >
                        {@render icon(
                            expanded
                                ? 'M9 9 4.5 4.5M9 9V5.25M9 9H5.25M15 9l4.5-4.5M15 9h3.75M15 9V5.25M9 15l-4.5 4.5M9 15H5.25M9 15v3.75M15 15l4.5 4.5M15 15h3.75M15 15v3.75'
                                : 'M4.5 9V4.5M4.5 4.5H9M4.5 4.5 9.75 9.75M19.5 9V4.5M19.5 4.5H15M19.5 4.5 14.25 9.75M4.5 15v4.5M4.5 19.5H9M4.5 19.5l5.25-5.25M19.5 15v4.5M19.5 19.5H15M19.5 19.5l-5.25-5.25'
                        )}
                    </button>
                {/if}
            </div>
        </div>
    {/if}
</dialog>

{#snippet icon(path: string)}
    <svg width="24" height="24" fill="none" viewBox="0 0 24 24" aria-hidden="true">
        <path
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d={path}
        ></path>
    </svg>
{/snippet}

<style>
    dialog {
        visibility: inherit;
    }

    dialog[open] {
        display: grid;
        grid-template:
            'toolbar toolbar' minmax(0, max-content)
            'board beside' minmax(0, 1fr)
            'below below' auto
            / minmax(0, 1fr) auto;
    }

    dialog.full-screen {
        overscroll-behavior: contain;
        backdrop-filter: blur(1px);
    }

    .toolbar {
        grid-area: toolbar;
    }

    .beside {
        grid-area: beside;
        min-height: 0;
    }

    .below {
        grid-area: below;
    }

    .scaling-surface {
        grid-area: board;
        box-sizing: border-box;
        min-width: 0;
        min-height: 0;
        overflow: clip;
        outline: none;
        touch-action: none;
    }

    .full-screen > .scaling-surface,
    .full-screen > .beside:has(> :global(*)) {
        padding: var(--full-screen-padding, 8px);
    }

    /* The board's own margin already parts the two. */
    .full-screen > .beside:has(> :global(*)) {
        padding-left: 0;
    }

    .scaling-surface,
    .scaling-surface :global(*) {
        -webkit-user-select: none;
        user-select: none;
    }

    /* Stands on the foot of the board's room and never lower than the controls are tall, so under a
       toolbar as tall as the screen they rise over it and the way out of full screen stays in sight. */
    .controls-corner {
        position: absolute;
        grid-area: board;
        bottom: 0;
        display: flex;
        min-height: 100%;
        pointer-events: none;
    }

    .zoom-controls {
        display: flex;
        flex-direction: var(--zoom-controls-direction, row);
        gap: 8px;
        margin: var(--zoom-controls-margin, 0);
        padding: var(--zoom-controls-padding, 4px 8px);
        border: var(--zoom-controls-border, 2px solid oklch(0.373 0.034 259.733));
        border-radius: var(--zoom-controls-radius, 8px);
        color: var(--zoom-controls-color, oklch(0.872 0.01 258.338));
        background: var(--zoom-controls-background, rgb(0 0 0 / 0.7));
        box-shadow: var(--zoom-controls-shadow, none);
        pointer-events: auto;
        touch-action: manipulation;
    }

    .full-screen .zoom-controls {
        margin: var(--zoom-controls-margin, 8px);
    }

    .zoom-controls .off {
        color: var(--zoom-controls-off-color, oklch(0.373 0.034 259.733));
    }

    .top-left,
    .top-right {
        align-items: flex-start;
    }

    .bottom-left,
    .bottom-right {
        align-items: flex-end;
    }

    .top-left,
    .bottom-left {
        left: 0;
    }

    .top-right,
    .bottom-right {
        right: 0;
    }
</style>
