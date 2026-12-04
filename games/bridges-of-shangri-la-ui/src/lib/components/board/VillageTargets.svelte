<script lang="ts">
    import { ActionType } from '@tabletop/bridges-of-shangri-la'
    import { VILLAGE_RADIUS, villageCenter } from '$lib/board/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import { pressOnKey } from '$lib/utils/pressOnKey.js'

    let { slotVillages }: { slotVillages: number[] } = $props()

    const session = getGameSession()

    type VillageTarget = { village: number; role: 'slots' | 'origin' | 'chosen' | 'destination' }

    const targets: VillageTarget[] = $derived.by(() => {
        if (session.activeAction !== ActionType.BeginJourney) {
            return slotVillages.map((village) => ({ village, role: 'slots' }))
        }
        if (session.origin === undefined) {
            return session.origins.map((village) => ({ village, role: 'origin' }))
        }
        return [
            { village: session.origin, role: 'chosen' },
            ...session.destinations.map((village): VillageTarget => ({
                village,
                role: 'destination'
            }))
        ]
    })

    const LABELS = {
        slots: 'Choose village',
        origin: 'Migrate students from village',
        chosen: 'Choose another origin than village',
        destination: 'Migrate students to village'
    }

    let touched = false

    function press({ village, role }: VillageTarget) {
        switch (role) {
            case 'slots':
                chooseSlotIn(village)
                return
            case 'origin':
            case 'chosen':
                session.chooseOrigin(village)
                return
            case 'destination':
                if (touched && session.confirmableDestination !== village) {
                    session.considerDestination(village)
                } else {
                    session.migrateTo(village)
                }
        }
    }

    function chooseSlotIn(village: number) {
        const slots = session.slotTargets.filter((target) => target.village === village)
        if (slots.length === 1) {
            session.chooseSlot(slots[0])
        } else {
            session.openPicker(village)
        }
    }

    function hover(target: VillageTarget, entered: boolean) {
        if (target.role === 'destination') {
            session.hoverDestination(entered ? target.village : undefined)
        }
    }
</script>

{#each targets as target (`${target.role}-${target.village}`)}
    {@const center = villageCenter(target.village)}
    <g
        id="bridges-village-{target.village}"
        class="village {target.role}"
        class:considered={session.previewDestination === target.village}
        role="button"
        tabindex="0"
        aria-label="{LABELS[target.role]} {target.village + 1}"
        transform="translate({center.x} {center.y})"
        onpointerdown={(event) => (touched = event.pointerType !== 'mouse')}
        onclick={() => press(target)}
        onkeydown={pressOnKey(() => {
            touched = false
            press(target)
        })}
        onpointerenter={(event) => event.pointerType === 'mouse' && hover(target, true)}
        onpointerleave={() => hover(target, false)}
        onfocus={(event) => event.currentTarget.matches(':focus-visible') && hover(target, true)}
        onblur={() => hover(target, false)}
    >
        <circle class="reach" r={VILLAGE_RADIUS + 14}></circle>
        <circle class="edge" r={VILLAGE_RADIUS}></circle>
        <circle class="ring" r={VILLAGE_RADIUS}></circle>
    </g>
{/each}

<style>
    .village {
        cursor: pointer;
        outline: none;
    }

    .reach {
        fill: transparent;
    }

    .edge {
        fill: none;
        stroke: #1b1712;
        stroke-width: 11;
    }

    .ring {
        fill: none;
        stroke: #ffe94a;
        stroke-width: 6;
    }

    .chosen .ring {
        stroke: #ffffff;
    }

    .village:hover .ring,
    .village:focus-visible .ring,
    .considered .ring {
        stroke: #ffffff;
        stroke-width: 8;
    }
</style>
