<script lang="ts">
    import { Routes, type RouteMedium } from '@tabletop/feudum'
    import { MapAsset, assetUrl } from '$lib/art/assetMap.js'
    import { PlainChrome, dimmedWithRest, type BoardChrome } from '$lib/model/boardChrome.js'
    import { mapVeil } from '$lib/model/mapVeil.js'
    import { FarInk, coreOf, roadGlow, type GlowStroke } from '$lib/model/pickLook.js'
    import { LitRouteLooks } from '$lib/model/routeLooks.js'
    import { RoutePaths, routeD, routeOfStep, routePointAt } from '$lib/utils/boardGeometry.js'
    import DimVeil from './DimVeil.svelte'
    import RouteGlyph from './RouteGlyph.svelte'

    /**
     * R-1.2.2 The printed map carries its routes. R-3.7.1 A Move's reach and trail are lit over
     * either.
     */
    let { chrome = PlainChrome }: { chrome?: BoardChrome } = $props()

    const Lines: Record<
        RouteMedium,
        { token: string; width: number; dash?: string; cap: 'round' | 'butt' }
    > = {
        road: { token: 'road', width: 7, cap: 'round' },
        ship: { token: 'ship', width: 5, dash: '1 11', cap: 'round' },
        submersible: { token: 'submersible', width: 4, dash: '16 7 2 7', cap: 'butt' },
        'flying-machine': { token: 'flying', width: 4, dash: '2 14', cap: 'round' },
        ferry: { token: 'ferry', width: 5, dash: '12 6', cap: 'butt' }
    }
    const TrailWidth = 8
    let drawn = $derived(assetUrl(MapAsset) ? [] : Routes)
    let trail = $derived(
        (chrome.offer.trail ?? []).flatMap((step) => {
            const route = routeOfStep(step)
            const path = route && RoutePaths.get(route)
            return path ? [{ step, path, middle: routePointAt(path, 0.5) }] : []
        })
    )
    let reach = $derived(
        (chrome.offer.reachRoutes ?? []).flatMap((route) => {
            const path = RoutePaths.get(route.routeId)
            return path ? [{ route, path, look: LitRouteLooks[route.medium] }] : []
        })
    )
</script>

{#snippet glow(d: string, ink: string, strokes: readonly GlowStroke[])}
    <g data-pick-glow>
        {#each strokes as { width, opacity } (width)}
            <path
                {d}
                fill="none"
                stroke={ink}
                stroke-width={width}
                stroke-opacity={opacity}
                stroke-linecap="round"
            ></path>
        {/each}
    </g>
{/snippet}

<g>
    {#each drawn as route (route.id)}
        {@const path = RoutePaths.get(route.id)}
        {@const line = Lines[route.medium]}
        {#if path}
            {@const middle = routePointAt(path, 0.5)}
            <path
                d={routeD(path)}
                fill="none"
                stroke="var(--feudum-route-{line.token})"
                stroke-width={line.width}
                stroke-dasharray={line.dash}
                stroke-linecap={line.cap}
                data-route={route.id}
            ></path>
            <RouteGlyph medium={route.medium} x={middle.x} y={middle.y} />
        {/if}
    {/each}
</g>
{#if dimmedWithRest(chrome)}
    <DimVeil shape={mapVeil(chrome.offer)} />
{/if}
{#each reach as { route, path, look } (route.routeId)}
    <g
        data-reach-route="{route.from}>{route.to}"
        data-route-medium={route.medium}
        data-far={route.far ? '' : undefined}
    >
        {@render glow(routeD(path), look.ink, roadGlow(look.width, route.far ? 'far' : 'lit'))}
        <path
            d={routeD(path)}
            fill="none"
            stroke={route.far ? FarInk : look.ink}
            stroke-width={route.far ? 4 : look.width}
            stroke-dasharray={route.far ? '14 10' : look.dash}
            stroke-linecap={route.far ? 'round' : look.cap}
        ></path>
    </g>
{/each}
{#each trail as { step, path, middle } (step.n)}
    {@const ink = step.godspeed ? 'var(--feudum-accent-light)' : 'var(--feudum-accent)'}
    <g data-trail={step.n} data-godspeed={step.godspeed ? '' : undefined}>
        {@render glow(routeD(path), ink, roadGlow(TrailWidth, 'picked'))}
        <path
            d={routeD(path)}
            fill="none"
            stroke={ink}
            stroke-width={TrailWidth}
            stroke-linecap="round"
        ></path>
        <path
            d={routeD(path)}
            fill="none"
            stroke="var(--feudum-pick-core)"
            stroke-width={coreOf(TrailWidth)}
            stroke-linecap="round"
            data-pick-core
        ></path>
        <circle
            cx={middle.x}
            cy={middle.y}
            r="17"
            fill={ink}
            stroke="var(--feudum-halo)"
            stroke-width="4"
        ></circle>
        <text
            x={middle.x}
            y={middle.y + 8}
            text-anchor="middle"
            font-size="22"
            font-weight="700"
            fill="var(--feudum-primary)"
            style:font-family="var(--feudum-font-text)">{step.n}</text
        >
    </g>
{/each}
