<script lang="ts">
    import { centredTextShift } from '../presentation/textBaseline.js'
    import { contrastingTextColor } from '../colors/contrastingTextColor.js'
    import type { RevenueStageColors } from '../colors/revenueStageColors.js'
    // A medium city's ring stands clear of its town dot by the track's half-width.
    const TownRingGap = 3.4
    import MapTrackJoins from './MapTrackJoins.svelte'
    import MapRoutes from './MapRoutes.svelte'
    import MapBonusArrows from './MapBonusArrows.svelte'
    import TokenInitials from '../tokens/TokenInitials.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import { prefersReducedMotion } from 'svelte/motion'
    import { TokenSlides } from './tokenSlide.js'
    import type { StationAppearance } from './stationPresentation.js'
    import { closesSide, type StationReservation } from '@tabletop/18xx'
    import type { ShownReservation } from './shownReservations.js'
    import type { BoundingBox, Point } from '@tabletop/common'
    import TileArtwork from '../tiles/TileArtwork.svelte'
    import TileSymbol from '../tiles/TileSymbol.svelte'
    import { PortSymbol } from '../tiles/tileSymbols.js'
    import { terrainIcon } from './terrainIcons.js'
    import {
        ClassicTileAppearance,
        DefaultLabelFont,
        type TileAppearance
    } from '../tiles/tileAppearance.js'
    import { labelFontSize, TileRadius } from '../tiles/tileDrawing.js'
    import { watermarkPlacement } from './watermark.js'
    import {
        stationSlotPoint,
        borderDash,
        assertMapOverlays,
        laidNeighbors,
        mapViewport,
        type BoardArtwork,
        printedMapReservations,
        localLinePosition,
        mapBorderCosts,
        terrainRowWidths,
        type MapDrawing,
        type MapDrawnLocation,
        type MapSelection,
        type MapToken,
        type MapRoute,
        CaptionFontSize,
        TerrainNoteDrop,
        TerrainCostDrop,
        TokenTabReach,
        NoticeFontSize,
        NoticeY
    } from './mapDrawing.js'

    let {
        scene,
        legalLocationIds = [],
        highlightedLocationIds = legalLocationIds,
        outlinedLocationIds = [],
        maskUnavailableLocations = false,
        selectableLocationIds,
        previewLocationId,
        translucentLocationId,
        selection,
        tokens = [],
        reservations,
        placementPreviews = [],
        reservationInitials = false,
        stationAppearances = {},
        routes = [],
        appearance = ClassicTileAppearance,
        revenueStageColors,
        hexDiameter = 100,
        artwork,
        extents,
        terrainDiscounts = {},
        tileGroups = [],
        onselect
    }: {
        scene: MapDrawing
        legalLocationIds?: readonly string[]
        highlightedLocationIds?: readonly string[]
        /** Hexes outlined as a selected hex is, without selecting them. */
        outlinedLocationIds?: readonly string[]
        maskUnavailableLocations?: boolean
        /** The hexes a tap may select, where only some may: taps on the rest reach the board. */
        selectableLocationIds?: readonly string[]
        previewLocationId?: string
        /** Hexes one tile covers together, highlighted as one piece. */
        tileGroups?: readonly (readonly string[])[]
        translucentLocationId?: string
        selection?: MapSelection
        tokens?: readonly MapToken[]
        reservations?: readonly ShownReservation[]
        /** Tokens showing where a placement will put them, in their colours as a home's are. */
        placementPreviews?: readonly StationReservation[]
        /** Reservations other than placement previews drawn as the company's initials in black. */
        reservationInitials?: boolean
        stationAppearances?: Readonly<Record<string, StationAppearance>>
        routes?: readonly MapRoute[]
        revenueStageColors?: RevenueStageColors
        appearance?: TileAppearance
        hexDiameter?: number
        artwork?: BoardArtwork
        extents?: readonly BoundingBox[]
        /** Taken off printed terrain and border costs of each terrain kind. */
        terrainDiscounts?: Readonly<Record<string, number>>
        onselect?: (selection: MapSelection) => void
    } = $props()
    const viewport = $derived(mapViewport(scene, hexDiameter, artwork, extents))
    const slideToken = new TokenSlides(
        (locationId) => locationId === previewLocationId && !prefersReducedMotion.current
    ).action
    const sceneId = $props.id()
    const currentReservations: readonly ShownReservation[] = $derived([
        ...(reservations ?? printedMapReservations(scene)),
        ...placementPreviews,
        // A printed space stays held until any token stands in its city.
        ...scene.printedReservations.filter(
            (reservation) =>
                !tokens.some(
                    (token) =>
                        token.locationId === reservation.locationId &&
                        token.nodeId === reservation.nodeId
                )
        )
    ])
    // Homes and previewed placements keep their colours where other reservations grey.
    const colouredReservations = $derived([...printedMapReservations(scene), ...placementPreviews])
    function companyIdsAt(
        held: readonly StationReservation[],
        locationId: string,
        nodeId: string
    ): string[] {
        return held
            .filter(
                (reservation) =>
                    reservation.locationId === locationId && reservation.nodeId === nodeId
            )
            .map((reservation) => reservation.companyId)
    }
    const TokenOutlineWidth = 2.1
    const ReservationInk = '#000000'
    // A token's tab tucks behind its right side and reaches out to the room kept for it.
    const TabTuck = 3
    const TabHeight = 13
    const TabWidth = TokenTabReach
    const reservedAppearances = $derived({ ...scene.sharedStations, ...stationAppearances })
    const stationOutlines = $derived.by(() => {
        const outlines = new Map<string, string>()
        for (const entry of scene.locations)
            for (const marker of entry.location.markers ?? []) {
                const art = entry.markerArt[marker.id]
                if (art && 'stationOutline' in art)
                    outlines.set(art.stationOutline.stationId, art.stationOutline.color)
            }
        return outlines
    })
    const entries = $derived.by(() => {
        assertMapOverlays(scene, tokens, routes, currentReservations)
        return scene.locations
    })
    let focusedLocationId = $derived.by((): string | undefined => {
        scene
        return undefined
    })
    let hoveredLocationId = $derived.by((): string | undefined => {
        scene
        maskUnavailableLocations
        legalLocationIds
        return undefined
    })
    const pieceMembers = $derived(new Set(tileGroups.flat()))
    const highlightedIds = $derived.by(() => {
        const ids = new Set(
            entries
                .map((entry) => entry.location.id)
                .filter(
                    (id) =>
                        id === selection?.locationId ||
                        outlinedLocationIds.includes(id) ||
                        id === focusedLocationId ||
                        id === previewLocationId ||
                        (maskUnavailableLocations &&
                            id === hoveredLocationId &&
                            legalLocationIds.includes(id))
                )
        )
        for (const group of tileGroups)
            if (group.some((id) => ids.has(id))) for (const id of group) ids.add(id)
        return ids
    })
    const selectedPath = $derived(selection?.kind === 'path' ? selection.pathId : undefined)

    /** The colour a hex prints its ground in: the board's tint for its region, or its tile's. */
    function groundColor(entry: MapDrawnLocation): string {
        return entry.tint ?? appearance.colors[entry.face.color]
    }
    function printedAppearance(entry: MapDrawnLocation): TileAppearance {
        const ground = entry.tint
            ? { ...appearance, colors: { ...appearance.colors, [entry.face.color]: entry.tint } }
            : appearance
        return entry.outline.length < 6 ? { ...ground, edge: { color: 'none', width: 0 } } : ground
    }
    function borderColor(kind: string): string {
        return kind === 'water'
            ? '#226db5'
            : kind === 'mountain'
              ? '#875e36'
              : kind === 'province'
                ? '#8a6a3f'
                : kind === 'political'
                  ? '#e8c22e'
                  : '#b02235'
    }
    const borderCosts = $derived(
        mapBorderCosts(scene).map((cost) => ({
            ...cost,
            amount: Math.max(0, cost.amount - (terrainDiscounts[cost.kind] ?? 0))
        }))
    )
    // A hex of several terrain kinds takes its largest discount once.
    function terrainCost(terrain: { cost: number; kinds: readonly string[] }) {
        return Math.max(
            0,
            terrain.cost - Math.max(0, ...terrain.kinds.map((kind) => terrainDiscounts[kind] ?? 0))
        )
    }

    function select(event: MouseEvent | KeyboardEvent, target: MapSelection) {
        if (!onselect) return
        if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return
        event.stopPropagation()
        event.preventDefault()
        if (maskUnavailableLocations && !legalLocationIds.includes(target.locationId)) return
        onselect?.(target)
    }
</script>

{#snippet tokenOutline(center: Point, radius: number, color: string | undefined)}
    {#if color}
        <circle
            cx={center.x}
            cy={center.y}
            r={radius + TokenOutlineWidth / 2}
            fill="none"
            stroke={color}
            stroke-width={TokenOutlineWidth}
        ></circle>
    {/if}
{/snippet}

<svg
    xmlns="http://www.w3.org/2000/svg"
    width={viewport.width}
    height={viewport.height}
    viewBox={`${viewport.bounds.x} ${viewport.bounds.y} ${viewport.bounds.width} ${viewport.bounds.height}`}
    data-presentation={artwork ? 'published' : 'generic'}
    role="group"
    aria-label={`${scene.map.definition.name} map`}
    class="map-scene"
>
    {#if artwork}
        <image
            data-map-layer="board-artwork"
            href={artwork.imageUrl}
            {...viewport.bounds}
            preserveAspectRatio="none"
            pointer-events="none"
        ></image>
    {/if}
    {#each entries as entry (entry.location.id)}
        {@const id = entry.location.id}

        {@const available =
            !!onselect &&
            (!maskUnavailableLocations || legalLocationIds.includes(id)) &&
            (!selectableLocationIds || selectableLocationIds.includes(id))}
        {@const selected = selection?.locationId === id}
        {@const target: MapSelection = { kind: 'hex', locationId: id }}
        {#if entry.hidden}
            <g data-map-location={id} data-placed={entry.placed} data-hidden="true"></g>
        {:else}
            <g
                transform={`translate(${entry.center.x} ${entry.center.y})`}
                data-map-location={id}
                data-placed={entry.placed}
                opacity={id === translucentLocationId ? 0.55 : 1}
                class:unavailable={!available}
                aria-disabled={!available}
                role="button"
                tabindex={available ? 0 : -1}
                aria-label={`${id}${entry.location.name ? ` ${entry.location.name}` : ''}`}
                aria-pressed={selected}
                onfocus={(event) =>
                    (focusedLocationId = event.currentTarget.matches(':focus-visible')
                        ? id
                        : undefined)}
                onblur={() => (focusedLocationId = undefined)}
                onpointerenter={() => (hoveredLocationId = id)}
                onpointerleave={() => (hoveredLocationId = undefined)}
                onclick={(event) => select(event, target)}
                onkeydown={(event) => select(event, target)}
            >
                {#snippet selectedTrack()}
                    {#if selected && selection?.kind === 'path'}
                        {#each entry.drawing.paths.filter((path) => path.id === selectedPath) as path (path.id)}
                            <path d={path.d} fill="none" stroke="#d52f83" stroke-width="3"></path>
                        {/each}
                    {/if}
                {/snippet}
                <polygon points={entry.drawing.polygon} fill="transparent"></polygon>
                {#if !artwork || entry.placed}
                    <TileArtwork
                        face={entry.face}
                        drawing={entry.drawing}
                        appearance={printedAppearance(entry)}
                        {revenueStageColors}
                        showZeroRevenue={false}
                        joints={entry.joints}
                        printedSpaces={false}
                    >
                        {#snippet trackOverlay()}
                            {@render selectedTrack()}
                        {/snippet}
                    </TileArtwork>
                {:else}
                    {@render selectedTrack()}
                {/if}
                {#each entry.drawing.nodes as node (node.node.id)}
                    {@const reservedCompanyIds = companyIdsAt(
                        currentReservations,
                        id,
                        node.node.id
                    )}
                    <!-- A reservation holds a space, not a particular one: show it in the free spaces,
                         then on the stations it may take the place of. -->
                    {@const slotToken = (slot: number) =>
                        tokens.find(
                            (token) =>
                                token.locationId === id &&
                                token.nodeId === node.node.id &&
                                token.slot === slot
                        )}
                    {@const reservedBySlot = [
                        ...node.slots.map((_, slot) => slot).filter((slot) => !slotToken(slot)),
                        ...node.slots
                            .map((_, slot) => slot)
                            .filter((slot) => slotToken(slot)?.replaceable)
                    ]
                        .slice(0, reservedCompanyIds.length)
                        .reduce<Record<number, string>>(
                            (reserved, slot, index) => ({
                                ...reserved,
                                [slot]: reservedCompanyIds[index]
                            }),
                            {}
                        )}
                    {@const tokenSize = 2 * node.slotRadius}
                    {@const colouredCompanyIds = scene.greyNonHomeReservations
                        ? companyIdsAt(colouredReservations, id, node.node.id)
                        : []}
                    {@const unreservedCompanyIds = companyIdsAt(
                        currentReservations.filter((reservation) => reservation.unreserved),
                        id,
                        node.node.id
                    )}
                    {@const previewedCompanyIds = reservationInitials
                        ? companyIdsAt(placementPreviews, id, node.node.id)
                        : []}
                    {#each node.slots as point, slot (slot)}
                        {@const token = tokens.find(
                            (token) =>
                                token.locationId === id &&
                                token.nodeId === node.node.id &&
                                token.slot === slot
                        )}
                        {#if token}
                            <g
                                data-map-token={token.id}
                                use:slideToken={{
                                    id: token.id,
                                    locationId: id,
                                    nodeId: node.node.id,
                                    point
                                }}
                            >
                                <CompanyToken
                                    appearance={token}
                                    size={tokenSize}
                                    x={point.x - tokenSize / 2}
                                    y={point.y - tokenSize / 2}
                                />
                                {@render tokenOutline(
                                    point,
                                    node.slotRadius,
                                    stationOutlines.get(token.id)
                                )}
                            </g>
                        {/if}
                        {@const reservedAppearance = reservedAppearances[reservedBySlot[slot]]}
                        {#if token && reservedAppearance}
                            <!-- The station a reserved home will take the place of keeps its token; the
                                 home is a small token on its edge. -->
                            {@const badge = tokenSize * 0.7}
                            <g class="reserved-badge" data-map-reservation={reservedBySlot[slot]}>
                                <title>{`Reserved for ${reservedAppearance.label}`}</title>
                                <CompanyToken
                                    appearance={reservedAppearance}
                                    size={badge}
                                    x={point.x + node.slotRadius * 1.05 - badge / 2}
                                    y={point.y + node.slotRadius * 0.55 - badge / 2}
                                />
                            </g>
                        {/if}
                        {#if !token && reservedAppearance}
                            {@const companyId = reservedBySlot[slot]}
                            {@const x = point.x - tokenSize / 2}
                            {@const y = point.y - tokenSize / 2}
                            {@const subdued =
                                scene.greyNonHomeReservations &&
                                !colouredCompanyIds.includes(companyId)}
                            {@const asInitials =
                                reservationInitials &&
                                !reservedAppearance.solid &&
                                !previewedCompanyIds.includes(companyId)}
                            {@const greyed = subdued && !asInitials}
                            {@const greyId = `${sceneId}-grey-${id}-${node.node.id}-${slot}`}
                            {#if greyed}<filter
                                    id={greyId}
                                    filterUnits="userSpaceOnUse"
                                    {x}
                                    {y}
                                    width={tokenSize}
                                    height={tokenSize}
                                    color-interpolation-filters="sRGB"
                                    ><feColorMatrix type="saturate" values="0"
                                    ></feColorMatrix></filter
                                >{/if}
                            <g
                                class:faded={asInitials ? subdued : !subdued}
                                filter={greyed ? `url(#${greyId})` : undefined}
                                data-map-reservation={companyId}
                            >
                                <title
                                    >{`${unreservedCompanyIds.includes(companyId) ? 'Home of' : 'Reserved for'} ${reservedAppearance.label}`}</title
                                >
                                {#if asInitials}
                                    <svg
                                        {x}
                                        {y}
                                        width={tokenSize}
                                        height={tokenSize}
                                        viewBox="0 0 40 40"
                                        aria-hidden="true"
                                        ><TokenInitials
                                            label={reservedAppearance.label}
                                            fill={ReservationInk}
                                        /></svg
                                    >
                                {:else}
                                    <CompanyToken
                                        appearance={reservedAppearance}
                                        size={tokenSize}
                                        {x}
                                        {y}
                                    />
                                {/if}
                            </g>
                        {:else if slot === 0 && reservedCompanyIds.length && !token && !reservedAppearances[reservedCompanyIds[0]]}
                            <text
                                x={point.x}
                                y={point.y}
                                text-anchor="middle"
                                dy={centredTextShift(5)}
                                font-size="5"
                                fill="#52545b"
                                paint-order="stroke"
                                stroke="none"
                                stroke-width="1"
                                data-map-reservation>{reservedCompanyIds.join('/')}</text
                            >
                        {/if}
                    {/each}
                    {#each tokens.filter((token) => token.locationId === id && token.nodeId === node.node.id && token.slot >= node.slots.length) as token (token.id)}
                        {@const point = stationSlotPoint(node, token.slot) ?? node.center}
                        <g data-map-token={token.id} class="shared-space">
                            <CompanyToken
                                appearance={token}
                                size={tokenSize}
                                x={point.x - tokenSize / 2}
                                y={point.y - tokenSize / 2}
                            />
                        </g>
                    {/each}
                {/each}
                {#if entry.townRing}
                    {#each entry.drawing.nodes.filter((node) => node.node.kind === 'town') as node (node.node.id)}
                        <circle
                            class="town-ring"
                            data-map-town-ring={entry.location.id}
                            cx={node.center.x}
                            cy={node.center.y}
                            r={node.dotRadius + TownRingGap}
                        ></circle>
                    {/each}
                {/if}
                {#if !artwork || entry.placed}
                    <g
                        class="map-annotations"
                        fill="#202c31"
                        text-anchor="middle"
                        paint-order="stroke"
                        stroke={groundColor(entry)}
                        stroke-width="1.7"
                    >
                        {#if entry.terrainShown && entry.location.terrain}
                            {@const terrain = entry.location.terrain}
                            {@const cost = `${scene.terrainCostPrefix}${terrainCost(terrain)}`}
                            {@const widths = terrainRowWidths(terrain.kinds.length, cost)}
                            {@const iconWidth = widths.icons}
                            {@const stacked = entry.terrainCostBelow || entry.terrainSymbolsBelow}
                            {@const labelWidth = stacked ? 0 : widths.cost}
                            <g
                                data-map-terrain
                                transform={`translate(${entry.terrainPosition.x - (iconWidth + labelWidth) / 2} ${entry.terrainPosition.y})`}
                            >
                                {#each terrain.kinds as kind, index (kind)}
                                    {@const icon = terrainIcon(kind, scene.terrainIcons)}
                                    <g
                                        transform={`translate(${index * 19} ${entry.terrainSymbolsBelow ? TerrainCostDrop : 0})`}
                                        stroke="none"
                                    >
                                        {#if icon}
                                            <path d={icon.path} fill={icon.fill}></path>
                                        {:else if kind === 'water'}
                                            <path
                                                transform="translate(4 0) scale(0.75 1)"
                                                d="M0 -2 C3 -4 6 -4 9 -2 S15 0 18 -2 M0 2 C3 0 6 0 9 2 S15 4 18 2"
                                                fill="none"
                                                stroke="#287fab"
                                                stroke-width="1.8"
                                                stroke-linecap="round"
                                            ></path>
                                        {:else if kind === 'lake'}
                                            <path
                                                d="M5.5 -3.2 H13.5 M1.5 0 H17.5 M5.5 3.2 H13.5"
                                                fill="none"
                                                stroke="#287fab"
                                                stroke-width="1.8"
                                                stroke-linecap="round"
                                            ></path>
                                        {:else}
                                            <text x="8" y="4" font-size="11" font-weight="700"
                                                >{kind}</text
                                            >
                                        {/if}
                                    </g>
                                {/each}
                                {#if stacked}
                                    <text
                                        x={iconWidth / 2}
                                        y={entry.terrainCostBelow ? 4 + TerrainCostDrop : 4}
                                        font-size="10"
                                        font-weight="750">{cost}</text
                                    >
                                {:else}
                                    <text
                                        x={iconWidth ? iconWidth + 2 : 0}
                                        y="4"
                                        text-anchor="start"
                                        font-size="10"
                                        font-weight="750">{cost}</text
                                    >
                                {/if}
                            </g>
                            {#each (entry.location.markers ?? []).filter((marker) => {
                                const art = entry.markerArt[marker.id]
                                return !entry.placed && !!art && 'terrainNote' in art
                            }) as marker (marker.id)}
                                <text
                                    data-map-terrain-note={marker.id}
                                    x={entry.terrainPosition.x}
                                    y={entry.terrainPosition.y +
                                        TerrainNoteDrop +
                                        (stacked ? TerrainCostDrop : 0)}
                                    font-size="7"
                                    font-weight="750"
                                    fill={terrainIcon(terrain.kinds[0], scene.terrainIcons)?.fill ??
                                        '#287fab'}
                                    ><title>{marker.description}</title>{marker.label}</text
                                >
                            {/each}
                        {/if}
                        {#if entry.upgradeLabels.length}
                            {@const text = entry.upgradeLabels.join(' ')}
                            {@const font = appearance.labelFont ?? DefaultLabelFont}
                            {@const size = labelFontSize(text, font.size, font.longSize)}
                            <g
                                data-map-upgrade-label
                                transform={`translate(${entry.upgradeLabelPosition.x} ${entry.upgradeLabelPosition.y})`}
                                aria-label={`${text} upgrade location`}
                                fill={appearance.ink}
                                stroke="none"
                            >
                                <text
                                    x="0"
                                    dy={centredTextShift(size)}
                                    font-size={size}
                                    font-weight={font.weight}
                                    font-family={font.family}>{text}</text
                                >
                            </g>
                        {/if}
                        {#each entry.location.markers ?? [] as marker (marker.id)}
                            {@const art = entry.markerArt[marker.id]}
                            {#if art && 'imageUrl' in art && !entry.placed}
                                <image href={art.imageUrl} x="-25" y="-25" width="50" height="40"
                                ></image>
                            {:else if art && 'notice' in art && !entry.placed}
                                <text
                                    data-map-marker-notice={marker.id}
                                    y={NoticeY}
                                    dy={centredTextShift(NoticeFontSize)}
                                    font-size={NoticeFontSize}
                                    font-weight="650"
                                    fill={appearance.ink}
                                    ><title>{marker.description}</title>{marker.label}</text
                                >
                            {:else if art && 'note' in art && !entry.placed}
                                {@const lines = art.note.lines ?? [marker.label]}
                                <text
                                    data-map-marker-note={marker.id}
                                    y={art.note.at.y}
                                    font-size={art.note.fontSize}
                                    font-weight="700"
                                    stroke="none"
                                    fill={art.note.offHex
                                        ? 'var(--rail-text, #514536)'
                                        : appearance.ink}
                                    ><title>{marker.description}</title
                                    >{#each lines as line, index (index)}<tspan
                                            x={art.note.at.x}
                                            dy={index ? art.note.fontSize * 1.2 : 0}>{line}</tspan
                                        >{/each}</text
                                >
                            {:else if art && 'centeredLabel' in art && !entry.placed}
                                <text
                                    data-map-marker-label={marker.id}
                                    text-anchor="middle"
                                    dy={centredTextShift(10)}
                                    font-size="10"
                                    font-weight="750"
                                    fill={appearance.ink}>{marker.label}</text
                                >
                            {:else if art && 'tileSymbol' in art && !entry.face.symbols?.includes(art.tileSymbol)}
                                <g
                                    data-map-marker-symbol={art.tileSymbol}
                                    transform={`translate(${art.at?.x ?? 0} ${art.at?.y ?? 31})`}
                                    stroke="none"
                                >
                                    <title>{marker.label}</title>
                                    <TileSymbol
                                        symbol={art.tileSymbol}
                                        ink={appearance.ink}
                                        paper={appearance.paper}
                                    />
                                </g>
                            {/if}
                        {/each}
                        {#each entry.revenueAnnotations as annotation, index (index)}
                            {#if annotation.kind === 'badge'}
                                <g
                                    data-map-revenue-badge={annotation.markerId}
                                    transform={`translate(${annotation.x} ${annotation.y})`}
                                    stroke="none"
                                >
                                    {#if annotation.arrows}
                                        {@const x = annotation.width / 2}
                                        {@const y = annotation.height / 2}
                                        <polygon
                                            points={`${-x - y},0 ${-x},${-y} ${x},${-y} ${x + y},0 ${x},${y} ${-x},${y}`}
                                            fill={appearance.ink}
                                        ></polygon>
                                    {:else}
                                        <rect
                                            x={-annotation.width / 2}
                                            y={-annotation.height / 2}
                                            width={annotation.width}
                                            height={annotation.height}
                                            rx="5.5"
                                            fill={appearance.ink}
                                        ></rect>
                                    {/if}
                                    <text
                                        text-anchor="middle"
                                        dy={centredTextShift(8)}
                                        font-size="8"
                                        font-weight="800"
                                        fill={appearance.paper}>{annotation.label}</text
                                    >
                                </g>
                            {:else if annotation.kind === 'box'}
                                <g
                                    data-map-revenue-box={annotation.markerId}
                                    transform={`translate(${annotation.x} ${annotation.y})`}
                                >
                                    <rect
                                        x={-annotation.width / 2}
                                        y={-annotation.height / 2}
                                        width={annotation.width}
                                        height={annotation.height}
                                        fill={appearance.paper}
                                        stroke={appearance.ink}
                                        stroke-width="0.8"
                                    ></rect>
                                    {#each annotation.lines as line, index (index)}<text
                                            text-anchor="middle"
                                            y={(index - (annotation.lines.length - 1) / 2) * 10}
                                            dy={centredTextShift(8)}
                                            font-size="8"
                                            font-weight="800"
                                            stroke="none"
                                            fill={appearance.ink}>{line}</text
                                        >{/each}
                                </g>
                            {:else if annotation.kind === 'caption'}
                                <text
                                    data-map-revenue-caption={annotation.markerId}
                                    x={annotation.x}
                                    y={annotation.y}
                                    dy={centredTextShift(CaptionFontSize)}
                                    font-size={CaptionFontSize}
                                    font-weight="700"
                                    ><title>{annotation.label}</title>{annotation.caption}</text
                                >
                            {:else if annotation.kind === 'token'}
                                {#if annotation.tab}
                                    {@const side = annotation.tab.left ? -1 : 1}
                                    {@const reach =
                                        annotation.radius - TabTuck + (TabWidth + TabTuck) / 2}
                                    {@const middle = annotation.x + side * reach}
                                    {@const text =
                                        annotation.x + side * (annotation.radius + TabWidth / 2)}
                                    <g data-map-token-tab={annotation.markerId} stroke="none">
                                        <rect
                                            x={middle - (TabWidth + TabTuck) / 2}
                                            y={annotation.y - TabHeight / 2}
                                            width={TabWidth + TabTuck}
                                            height={TabHeight}
                                            rx="2.5"
                                            fill={annotation.tab.fill ?? '#ffffff'}
                                            stroke={appearance.ink}
                                            stroke-width="0.7"
                                        ></rect>
                                        <text
                                            x={text}
                                            y={annotation.y - 1.3}
                                            text-anchor="middle"
                                            dy={centredTextShift(6.6)}
                                            font-size="6.6"
                                            font-weight="800"
                                            fill={contrastingTextColor(
                                                annotation.tab.fill ?? '#ffffff'
                                            )}>{annotation.tab.label}</text
                                        >
                                        <text
                                            x={text}
                                            y={annotation.y + 3.9}
                                            text-anchor="middle"
                                            dy={centredTextShift(3.6)}
                                            font-size="3.6"
                                            font-weight="800"
                                            letter-spacing="0.25"
                                            fill={contrastingTextColor(
                                                annotation.tab.fill ?? '#ffffff'
                                            )}>{annotation.tab.caption}</text
                                        >
                                    </g>
                                {/if}
                                <image
                                    data-map-placed-token={annotation.markerId}
                                    href={annotation.imageUrl}
                                    x={annotation.x - annotation.radius}
                                    y={annotation.y - annotation.radius}
                                    width={annotation.radius * 2}
                                    height={annotation.radius * 2}
                                    ><title>{annotation.label}</title></image
                                >
                                {@render tokenOutline(
                                    annotation,
                                    annotation.radius,
                                    annotation.outline
                                )}
                            {:else}
                                <g
                                    data-map-revenue-symbol={annotation.markerId}
                                    transform={`translate(${annotation.x} ${annotation.y}) scale(${annotation.radius / PortSymbol.radius})`}
                                >
                                    <title>{annotation.label}</title>
                                    <TileSymbol
                                        symbol={annotation.symbol}
                                        ink={appearance.ink}
                                        paper={annotation.symbol === 'port'
                                            ? (appearance.colors.blue ?? appearance.paper)
                                            : appearance.paper}
                                    />
                                    <circle
                                        r={PortSymbol.radius}
                                        fill="none"
                                        stroke="#5d584a"
                                        stroke-width="0.5"
                                    ></circle>
                                </g>
                            {/if}
                        {/each}
                        <text y="36" font-size="5" font-weight="650" data-map-markers
                            >{(entry.location.markers ?? [])
                                .filter((marker) => !entry.markerArt[marker.id])
                                .map((marker) => marker.label)
                                .join(' · ')}</text
                        >
                    </g>
                {/if}
                {#each entry.drawing.paths as path (path.id)}
                    {@const pathTarget: MapSelection = { kind: 'path', locationId: id, pathId: path.id }}
                    <path
                        data-map-path={path.id}
                        d={path.d}
                        fill="none"
                        stroke="transparent"
                        stroke-width="12"
                        role="button"
                        tabindex={available ? 0 : -1}
                        aria-label={`${id} path ${path.id}`}
                        class="hit-path"
                        onclick={(event) => select(event, pathTarget)}
                        onkeydown={(event) => select(event, pathTarget)}
                    ></path>
                {/each}
                {#each entry.drawing.nodes as node (node.node.id)}
                    {#if node.slots.length === 0}
                        {@const nodeTarget: MapSelection = { kind: 'node', locationId: id, nodeId: node.node.id }}
                        <circle
                            data-map-node={node.node.id}
                            cx={node.center.x}
                            cy={node.center.y}
                            r={Math.max(9, node.dotRadius)}
                            fill="transparent"
                            role="button"
                            tabindex={available ? 0 : -1}
                            aria-label={`${id} ${node.node.kind} ${node.node.id}`}
                            class="hit-node"
                            onclick={(event) => select(event, nodeTarget)}
                            onkeydown={(event) => select(event, nodeTarget)}
                        ></circle>
                    {/if}
                    {#each node.slots as point, slot (slot)}
                        {@const slotTarget: MapSelection = { kind: 'slot', locationId: id, nodeId: node.node.id, slot }}
                        <circle
                            data-map-slot={`${node.node.id}:${slot}`}
                            cx={point.x}
                            cy={point.y}
                            r={node.slotRadius}
                            fill="transparent"
                            stroke={selected &&
                            selection?.kind === 'slot' &&
                            selection.nodeId === node.node.id &&
                            selection.slot === slot
                                ? '#d52f83'
                                : 'none'}
                            stroke-width="2"
                            role="button"
                            tabindex={available ? 0 : -1}
                            aria-label={`${id} ${node.node.id} slot ${slot + 1}`}
                            class="hit-node"
                            onclick={(event) => select(event, slotTarget)}
                            onkeydown={(event) => select(event, slotTarget)}
                        ></circle>
                    {/each}
                {/each}
            </g>
        {/if}
    {/each}
    <!-- Shapes a hex prints past its sides lie on the board beside it, under any tile laid there. -->
    <g data-map-layer="overhangs" fill={appearance.ink} pointer-events="none" aria-hidden="true">
        {#each entries.filter((entry) => !entry.hidden && entry.drawing.overhangs.length) as entry (entry.location.id)}
            {@const maskId = `${sceneId}-overhangs-${entry.location.id}`}
            {@const reach = 3 * TileRadius}
            <mask
                id={maskId}
                maskUnits="userSpaceOnUse"
                x={entry.center.x - reach}
                y={entry.center.y - reach}
                width={2 * reach}
                height={2 * reach}
            >
                <rect
                    x={entry.center.x - reach}
                    y={entry.center.y - reach}
                    width={2 * reach}
                    height={2 * reach}
                    fill="white"
                ></rect>
                {#each laidNeighbors(scene, entry) as other (other.location.id)}
                    <polygon
                        transform={`translate(${other.center.x} ${other.center.y})`}
                        points={other.drawing.polygon}
                        fill="black"
                    ></polygon>
                {/each}
            </mask>
            <g mask={`url(#${maskId})`}>
                <g transform={`translate(${entry.center.x} ${entry.center.y})`}>
                    {#each entry.drawing.overhangs as points, index (index)}
                        <polygon {points} data-map-overhang={entry.location.id}></polygon>
                    {/each}
                </g>
            </g>
        {/each}
    </g>
    <g data-map-layer="printed-lines" fill="none" pointer-events="none" aria-hidden="true">
        {#each entries
            .filter((entry) => !entry.placed && !entry.hidden)
            .flatMap((entry) => entry.printedLines.map((line, index) => ({ entry, line, index })))
            .sort((a, b) => a.line.width - b.line.width) as { entry, line, index } (`${entry.location.id}:${line.d}`)}
            {@const clipId = `${sceneId}-printed-line-${entry.location.id}-${index}`}
            <!-- A line's round cap and width stop at its hex, so they never reach a tile next door. -->
            <clipPath id={clipId}>
                <polygon points={entry.drawing.polygon}></polygon>
            </clipPath>
            <path
                transform={`translate(${entry.center.x} ${entry.center.y})`}
                clip-path={`url(#${clipId})`}
                d={line.d}
                stroke={line.color}
                stroke-width={line.width}
                stroke-linecap="round"
                data-map-printed-line
            ></path>
        {/each}
    </g>
    {#if !artwork}
        <g data-map-layer="outlines" fill="none" pointer-events="none" aria-hidden="true">
            {#each entries as entry (entry.location.id)}
                <g
                    data-map-outline={entry.location.id}
                    transform={`translate(${entry.center.x} ${entry.center.y})`}
                    stroke={appearance.mapOutline?.color ?? '#566368'}
                    stroke-width={appearance.mapOutline?.width ?? 0.6}
                    stroke-linecap="round"
                >
                    {#each entry.outline as { start, end }, index (index)}
                        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y}></line>
                    {/each}
                    {#each entry.divisions as { start, end }, index (index)}
                        <line
                            data-map-division
                            x1={start.x}
                            y1={start.y}
                            x2={end.x}
                            y2={end.y}
                            stroke-width="2"
                        ></line>
                    {/each}
                </g>
            {/each}
        </g>
    {/if}
    {#if !artwork}
        <g data-map-layer="borders" pointer-events="none" aria-hidden="true">
            {#each entries as entry (entry.location.id)}
                <g transform={`translate(${entry.center.x} ${entry.center.y})`}>
                    {#each entry.borders.filter(({ border }) => !closesSide(border.kind)) as { start, end, border } (border.edge)}
                        {@const width = scene.borderWidths[border.kind] ?? 3}
                        {@const dash =
                            border.kind === 'province' || border.kind === 'political'
                                ? borderDash(start, end)
                                : undefined}
                        {#if dash}
                            <line
                                x1={start.x}
                                y1={start.y}
                                x2={end.x}
                                y2={end.y}
                                stroke={appearance.ink}
                                stroke-width={width + 1.4}
                                stroke-linecap="round"
                                stroke-dasharray={dash.array}
                                stroke-dashoffset={dash.offset}
                            ></line>
                        {/if}
                        <line
                            data-map-border={border.edge}
                            x1={start.x}
                            y1={start.y}
                            x2={end.x}
                            y2={end.y}
                            stroke={borderColor(border.kind)}
                            stroke-width={width}
                            stroke-linecap={dash ? 'round' : undefined}
                            stroke-dasharray={dash?.array}
                            stroke-dashoffset={dash?.offset}
                        ></line>
                    {/each}
                </g>
            {/each}
        </g>
        <MapTrackJoins {scene} {appearance} />
        <!-- Sides no track crosses, over the track joining hexes where the print runs track
             under one; round ends meet where they turn a corner. -->
        <g data-map-layer="closed-sides" pointer-events="none" aria-hidden="true">
            {#each entries as entry (entry.location.id)}
                <g transform={`translate(${entry.center.x} ${entry.center.y})`}>
                    {#each entry.borders.filter( ({ border }) => closesSide(border.kind) ) as { start, end, border } (border.edge)}<line
                            data-map-border={border.edge}
                            x1={start.x}
                            y1={start.y}
                            x2={end.x}
                            y2={end.y}
                            stroke={borderColor(border.kind)}
                            stroke-width={scene.borderWidths[border.kind] ?? 3}
                            stroke-linecap="round"
                        ></line>{/each}
                </g>
            {/each}
        </g>
    {/if}
    {#if routes.length}
        <MapRoutes {scene} {routes} {appearance} />
    {/if}
    {#if !artwork}
        <g data-map-layer="names" pointer-events="none" aria-hidden="true">
            {#each entries.filter((entry) => entry.nameShown) as entry (entry.location.id)}
                {#each entry.nameArcs as arc, index (index)}
                    {@const pathId = `${sceneId}-name-${entry.location.id}-${index}`}
                    <!-- Over the top the path runs clockwise; under the foot it runs back so the letters stay upright. -->
                    {@const middle = (arc.below ? 90 : -90) + arc.rotation}
                    {@const from = middle + (arc.below ? 120 : -120)}
                    {@const to = middle + (arc.below ? -120 : 120)}
                    <g
                        class="map-annotations"
                        transform={`translate(${entry.center.x + arc.center.x} ${entry.center.y + arc.center.y})`}
                        fill={appearance.ink}
                        paint-order="stroke"
                        stroke={groundColor(entry)}
                        stroke-width="1.4"
                    >
                        <path
                            id={pathId}
                            fill="none"
                            stroke="none"
                            d={`M ${arc.radius * Math.cos((from * Math.PI) / 180)} ${arc.radius * Math.sin((from * Math.PI) / 180)} A ${arc.radius} ${arc.radius} 0 1 ${arc.below ? 0 : 1} ${arc.radius * Math.cos((to * Math.PI) / 180)} ${arc.radius * Math.sin((to * Math.PI) / 180)}`}
                        ></path>
                        <text font-size="6" font-weight="700" letter-spacing="0.15"
                            ><textPath href={`#${pathId}`} startOffset="50%" text-anchor="middle"
                                >{arc.text}</textPath
                            ></text
                        >
                    </g>
                {/each}
            {/each}
            {#each entries.filter((entry) => entry.nameShown && !entry.nameArcs.length) as entry (entry.location.id)}
                {@const lines = entry.nameRows}
                <!-- A city name the title places itself matches the curved names in their styles. -->
                {@const curved = entry.namePlaced && appearance.cityNameArcs}
                {@const style = entry.nameStyle}
                {@const size = style?.fontSize ?? (curved ? 6 : 5)}
                <g
                    class="map-annotations"
                    data-map-name={entry.location.id}
                    transform={`translate(${entry.center.x + entry.nameBaseline.x} ${entry.center.y})`}
                    fill={style?.color ?? (curved ? appearance.ink : '#202c31')}
                    text-anchor="middle"
                    paint-order="stroke"
                    stroke={groundColor(entry)}
                    stroke-width={style ? 1 : curved ? 1.4 : 1.7}
                >
                    <text
                        font-size={size}
                        font-weight={style || curved ? 700 : 650}
                        font-family={style ? appearance.labelFont?.family : undefined}
                        letter-spacing={curved ? 0.15 : undefined}
                        word-spacing={style?.wordSpacing ? style.wordSpacing * size : undefined}
                        >{#each lines as line, index (index)}<tspan
                                x="0"
                                y={entry.nameBaseline.y + index * (style ? size * 1.2 : 6)}
                                >{line}</tspan
                            >{/each}</text
                    >
                </g>
            {/each}
        </g>
    {/if}
    {#if !artwork}
        <g data-map-layer="border-costs" pointer-events="none" aria-hidden="true">
            {#each borderCosts as cost (cost.key)}
                {@const text = `${scene.terrainCostPrefix}${cost.amount}`}
                {@const width = Math.max(12, text.length * 4.6 + 4)}
                <g
                    data-map-border-cost={cost.key}
                    transform={`translate(${cost.x} ${cost.y})`}
                    stroke="none"
                >
                    <rect
                        x={-width / 2}
                        y="-6"
                        {width}
                        height="12"
                        rx="1.5"
                        fill={borderColor(cost.kind)}
                        stroke={appearance.paper}
                        stroke-width="0.8"
                    ></rect>
                    <text
                        text-anchor="middle"
                        dy={centredTextShift(7.5)}
                        font-size="7.5"
                        font-weight="800"
                        fill={appearance.paper}>{text}</text
                    >
                </g>
            {/each}
        </g>
    {/if}
    <g data-map-layer="local-lines" pointer-events="none" aria-hidden="true">
        {#each entries as entry (entry.location.id)}
            {#each (entry.location.markers ?? []).filter((marker) => {
                const art = entry.markerArt[marker.id]
                return art && 'localLine' in art && (!entry.placed || ('onTile' in art && art.onTile))
            }) as marker (marker.id)}
                {@const tileTag = entry.placed ? entry.localLineOnTile : undefined}
                {@const position =
                    tileTag ?? localLinePosition(entry.markerArt[marker.id], entry.localLineAboveY)}
                {#if tileTag}
                    <g
                        data-map-marker-local-line={marker.id}
                        transform={`translate(${entry.center.x + position.x} ${entry.center.y + position.y})`}
                    >
                        <rect
                            x="-17"
                            y="-4.5"
                            width="34"
                            height="9"
                            rx="2"
                            fill={appearance.paper}
                            stroke={appearance.ink}
                            stroke-width="0.6"
                        ></rect>
                        <text
                            x="-15.5"
                            dy={centredTextShift(6)}
                            font-size="6"
                            font-weight="850"
                            stroke="none"
                            fill={appearance.ink}>{marker.label}</text
                        >
                        <path d="M6 0H13" stroke={appearance.ink} stroke-width="1.2"></path>
                        <circle
                            cx="6"
                            r="1.9"
                            fill={appearance.paper}
                            stroke={appearance.ink}
                            stroke-width="0.8"
                        ></circle>
                        <circle
                            cx="13"
                            r="1.9"
                            fill={appearance.paper}
                            stroke={appearance.ink}
                            stroke-width="0.8"
                        ></circle>
                    </g>
                {:else}
                    <g
                        data-map-marker-local-line={marker.id}
                        transform={`translate(${entry.center.x + position.x} ${entry.center.y + position.y})`}
                        fill={appearance.ink}
                    >
                        <text
                            x="-2"
                            text-anchor="end"
                            dy={centredTextShift(8)}
                            font-size="8"
                            font-weight="850"
                            paint-order="stroke"
                            stroke={groundColor(entry)}
                            stroke-width="2.4"
                            stroke-linejoin="round">{marker.label}</text
                        >
                        <path d="M4 0H14" stroke={appearance.ink} stroke-width="1.6"></path>
                        <circle
                            cx="4"
                            r="2.6"
                            fill={appearance.paper}
                            stroke={appearance.ink}
                            stroke-width="1"
                        ></circle>
                        <circle
                            cx="14"
                            r="2.6"
                            fill={appearance.paper}
                            stroke={appearance.ink}
                            stroke-width="1"
                        ></circle>
                    </g>
                {/if}
            {/each}
        {/each}
    </g>
    {#if maskUnavailableLocations}
        <g
            data-map-layer="unavailable"
            fill="#24272b"
            fill-opacity="0.45"
            pointer-events="none"
            aria-hidden="true"
        >
            <!-- A hex the board does not have stays undrawn, its mask too. -->
            {#each entries.filter((entry) => !entry.outOfPlay && !highlightedLocationIds.includes(entry.location.id)) as entry (entry.location.id)}
                <polygon
                    data-map-masked={entry.location.id}
                    transform={`translate(${entry.center.x} ${entry.center.y})`}
                    points={entry.drawing.polygon}
                ></polygon>
            {/each}
        </g>
    {/if}
    {#if !artwork && scene.bonusArrows.length}
        <MapBonusArrows arrows={scene.bonusArrows} {routes} {appearance} {revenueStageColors} />
    {/if}
    {#if scene.watermark}
        <!-- On the board in its area, across it; on the map alone along its line. It takes no
             pointer. -->
        {@const { at, size, angle } = watermarkPlacement(scene.watermark, !!extents?.length)}
        <text
            data-map-layer="watermark"
            x={at.x}
            y={at.y}
            transform={angle ? `rotate(${angle} ${at.x} ${at.y})` : undefined}
            text-anchor="middle"
            dominant-baseline="central"
            font-size={size}
            font-weight="800"
            letter-spacing="0.08em"
            fill="#c0392b"
            fill-opacity="0.75"
            pointer-events="none"
            aria-hidden="true">{scene.watermark.text}</text
        >
    {/if}
    <g
        data-map-layer="highlights"
        fill="none"
        stroke="#f07818"
        pointer-events="none"
        aria-hidden="true"
    >
        {#each entries.filter( (entry) => highlightedIds.has(entry.location.id) ) as entry (entry.location.id)}
            {#if pieceMembers.has(entry.location.id)}<path
                    data-map-highlight={entry.location.id}
                    data-track-preview={entry.location.id === previewLocationId
                        ? entry.location.id
                        : undefined}
                    data-map-hover={maskUnavailableLocations &&
                    entry.location.id === hoveredLocationId &&
                    legalLocationIds.includes(entry.location.id)
                        ? entry.location.id
                        : undefined}
                    transform={`translate(${entry.center.x} ${entry.center.y})`}
                    d={entry.outline
                        .map(({ start, end }) => `M${start.x} ${start.y}L${end.x} ${end.y}`)
                        .join('')}
                    stroke-width="5"
                    stroke-linecap="round"
                ></path>{:else}<polygon
                    data-map-highlight={entry.location.id}
                    data-track-preview={entry.location.id === previewLocationId
                        ? entry.location.id
                        : undefined}
                    data-map-hover={maskUnavailableLocations &&
                    entry.location.id === hoveredLocationId &&
                    legalLocationIds.includes(entry.location.id)
                        ? entry.location.id
                        : undefined}
                    transform={`translate(${entry.center.x} ${entry.center.y})`}
                    points={entry.drawing.polygon}
                    stroke-width="5"
                    stroke-linejoin="round"
                ></polygon>{/if}
        {/each}
    </g>
</svg>

<style>
    /* Opacity, not a CSS grayscale: WebKit ignores CSS filter functions on SVG elements, and
       players preferred faded colours for homes. */
    /* Small enough to read as a marker, not a station, so it keeps full strength. */
    .reserved-badge {
        opacity: 0.9;
    }
    .faded {
        opacity: 0.4;
    }
    .map-scene {
        display: block;
        font-family: ui-sans-serif, system-ui, sans-serif;
    }
    .map-annotations {
        pointer-events: none;
    }
    .unavailable {
        pointer-events: none;
    }
    [role='button'] {
        cursor: pointer;
        outline: none;
    }
    .hit-path:focus-visible {
        stroke: #d52f83;
        stroke-width: 4;
    }
    .hit-node:focus-visible {
        stroke: #d52f83;
        stroke-width: 2;
    }
    .town-ring {
        fill: none;
        stroke: #202c31;
        stroke-width: 1.6;
    }
</style>
