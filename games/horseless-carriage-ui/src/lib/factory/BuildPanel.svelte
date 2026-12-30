<script lang="ts">
    import {
        BuildFault,
        BuildStatus,
        DEALERS,
        DIMENSION_NAMES,
        MAINLINES,
        STATIONS,
        STATION_NAMES,
        StationKind,
        StationType,
        TECHNOLOGIES,
        ZONES,
        ZONE_NAMES,
        type BuildOrder
    } from '@tabletop/horseless-carriage'
    import BeltGroup from '$lib/components/BeltGroup.svelte'
    import Step from '$lib/components/Step.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { faultWords, isUnfinished } from '$lib/words/buildWords.js'
    import { counted } from '$lib/words/counted.js'
    import BeltPart from './BeltPart.svelte'
    import Blueprint from './Blueprint.svelte'

    const session = getGameSession()
    const { works } = session
    const isFirst = $derived(session.year === 0)

    const wrong = $derived(works.faults.filter((fault) => !isUnfinished(fault)))
    /** What is wrong with the plan, or else what it still lacks. */
    const faultText = $derived.by(() => {
        const { needs, chosen, settled } = works
        if (!session.me || !settled) return undefined
        const { stations } = settled.factory
        if (wrong.length > 0) {
            const text = faultWords(wrong[0], stations, session.me.brand)
            return wrong.length > 1
                ? `${text} (${counted(wrong.length - 1, 'more problem')})`
                : text
        }
        const [only] = needs.values()
        const told = (chosen && needs.get(chosen.id)) ?? (needs.size === 1 ? only : undefined)
        if (told) return faultWords(told, stations, session.me.brand)
        if (needs.size === 0) return undefined
        return `${needs.size} pieces are not finished. ${
            session.compact ? 'Choose one to see why.' : 'The orange tags show why.'
        }`
    })
    const FIRST = [StationType.Research, StationType.Planning]
    /** What the factory still needs before it can open. */
    const firstWords = $derived.by(() => {
        const missing = FIRST.filter((type) => works.leftOf(type) > 0)
        if (missing.length > 1) {
            return 'Choose a department to place. You need one of each, connected to the loading bay.'
        }
        return missing.length === 1
            ? `Now place the ${STATION_NAMES[missing[0]].toLowerCase()}.`
            : 'You can start with only one department of each kind. Remove the extra one.'
    })

    // A press on the button of a plan that is not ready asks what is still wrong with it.
    let askedOf: BuildOrder | undefined = $state.raw()
    const isAsked = $derived(askedOf === works.plan && works.tool === undefined && !works.ready)
    function finish() {
        if (works.ready) {
            void works.submit()
            return
        }
        works.drop()
        askedOf = works.plan
    }

    const prompt = $derived.by(() => {
        const { tool, chosen } = works
        if (isAsked) {
            return (
                faultText ??
                (isFirst ? firstWords : 'Place this year’s new floor before you finish.')
            )
        }
        if (tool?.kind === 'station') {
            const name = STATION_NAMES[tool.type].toLowerCase()
            const makesCars =
                session.introductory &&
                (tool.type === StationType.SportsLine || tool.type === StationType.TruckLine)
            return works.lacksRoom
                ? `There is no room for the ${name} there. Choose another spot.`
                : `Choose where to place the ${name}.${
                      makesCars ? ' In this introductory game it makes normal cars.' : ''
                  }`
        }
        if (tool?.kind === 'arrow') {
            return `Choose where to place the ${DIMENSION_NAMES[tool.dimension].toLowerCase()} arrow.`
        }
        if (tool?.kind === 'expansion' && works.lacksFlip) {
            return 'You cannot mirror the floor here because your factory would block its loading bay. Move it first.'
        }
        if (tool?.kind === 'expansion') {
            return works.plan.expansion
                ? 'Drag the new floor to a new spot, or confirm with the check mark.'
                : 'Choose where to place the new floor.'
        }
        if (
            session.me?.building === BuildStatus.Returned &&
            wrong.at(0)?.fault === BuildFault.SoldOut
        ) {
            return 'Another player took the last piece you planned to use. Change your plan.'
        }
        if (faultText) return faultText
        if (isFirst && !works.ready) return firstWords
        if (chosen && works.isPlanned(chosen.id)) {
            return `Drag the ${STATION_NAMES[chosen.type].toLowerCase()} to a new spot, or confirm with the check mark.`
        }
        if (isFirst) return 'Your factory is ready to open. You can still move the departments.'
        return works.needsExpansion
            ? 'Choose or drag pieces to add to your factory, then place this year’s new floor.'
            : 'Add more pieces, or finish building.'
    })
    const isWarning = $derived(isAsked || (wrong.length > 0 && prompt === faultText))

    const technologies = $derived(
        ZONES.map((zone) => ({
            zone,
            types: TECHNOLOGIES.filter((type) => {
                const station = STATIONS[type]
                return (
                    station.kind === StationKind.Technology &&
                    station.zone === zone &&
                    works.isAccessible(type)
                )
            })
        })).filter(({ types }) => types.length > 0)
    )
    const closed = $derived(TECHNOLOGIES.filter((type) => !works.isAccessible(type)))
    const dealers = $derived(DEALERS.filter((type) => works.leftOf(type) > 0))
    const added = $derived(works.plan.stations.length + works.plan.indicators.length)
    const isFloorInHand = $derived(works.tool?.kind === 'expansion')
</script>

<Step
    headline={isFirst ? ['Open', 'your', 'factory'] : ['Build', 'your', 'factory']}
    short={isFirst ? 'Open up' : 'Build'}
    {prompt}
    warning={isWarning}
>
    {#snippet buttons()}
        {#if !isFirst && (works.needsExpansion || isFloorInHand)}
            <button
                type="button"
                class="hc-button"
                aria-pressed={isFloorInHand}
                onclick={() => works.take({ kind: 'expansion' })}>Place new floor</button
            >
        {:else if !works.isEmpty}
            <button type="button" class="hc-button" onclick={() => works.clear()}>Start over</button
            >
        {/if}
        <button
            type="button"
            class="hc-button go"
            disabled={session.busy}
            aria-disabled={!works.ready}
            onclick={finish}
            >{isFirst
                ? 'Open factory'
                : works.ready && added === 0 && !session.compact
                  ? 'Add only new floor'
                  : 'Finish building'}</button
        >
    {/snippet}
    {#snippet aside()}
        {#if works.plan.stations.length > 0}
            <span class="hc-print">Your plan (hidden from other players)</span>
            <div class="plan">
                {#each works.plan.stations as { id, type } (id)}
                    <Blueprint {type} cell={16} />
                {/each}
            </div>
        {/if}
        {#if works.improvable.length > 0 && works.tool === undefined}
            <span class="hc-print"
                >{counted(works.improvable.length, 'station')} in your factory can have another arrow.
                Choose a station to add one.</span
            >
        {/if}
    {/snippet}
    {#snippet belt()}
        {#if isFirst}
            <BeltGroup title="Departments">
                <BeltPart type={StationType.Research} />
                <BeltPart type={StationType.Planning} />
            </BeltGroup>
        {:else}
            <BeltGroup title="Mainlines">
                {#each MAINLINES as type (type)}<BeltPart {type} />{/each}
            </BeltGroup>
            {#if dealers.length > 0}
                <BeltGroup title={dealers.length > 1 ? 'Dealerships' : 'Dealership'}>
                    {#each dealers as type (type)}<BeltPart {type} />{/each}
                </BeltGroup>
            {/if}
            <BeltGroup title="Departments">
                <BeltPart type={StationType.Planning} />
                <BeltPart type={StationType.Research} />
                <BeltPart type={StationType.Marketing} />
            </BeltGroup>
            {#each technologies as { zone, types } (zone)}
                <BeltGroup title={ZONE_NAMES[zone]} {zone}>
                    {#each types as type (type)}<BeltPart {type} />{/each}
                </BeltGroup>
            {/each}
            {#if closed.length > 0}
                <BeltGroup title="Needs more research" last>
                    <div class="closed">
                        {#each closed as type (type)}<BeltPart {type} closed />{/each}
                    </div>
                </BeltGroup>
            {/if}
        {/if}
    {/snippet}
</Step>

<style>
    .plan {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: flex-end;
    }

    .closed {
        display: grid;
        grid-template-rows: repeat(3, auto);
        grid-auto-flow: column;
        gap: 4px 7px;
        align-items: center;
    }
</style>
