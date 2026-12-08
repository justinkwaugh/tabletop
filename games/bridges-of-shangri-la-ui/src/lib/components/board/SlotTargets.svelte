<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import { ActionType, type Placement } from '@tabletop/bridges-of-shangri-la'
    import {
        SLOT_RADIUS,
        STUDENT_RISE,
        TOKEN_HEIGHT,
        TOKEN_RADIUS,
        tokenFoot,
        type Rank
    } from '$lib/board/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import { pressOnKey } from '$lib/utils/pressOnKey.js'
    import { DisciplineNames } from '$lib/utils/names.js'
    import Token from './Token.svelte'

    let { targets }: { targets: Placement[] } = $props()

    const session = getGameSession()
    const recruiting = $derived(session.activeAction === ActionType.RecruitStudents)
    const rank: Rank = $derived(recruiting ? 'student' : 'master')
    const tone = $derived.by(() => {
        assertExists(session.myPlayer, 'Only a seated player has slots to choose')
        return session.toneOf(session.myPlayer.id)
    })

    // An empty slot's ring lies on the board; a recruit's lies on its master's face, below where
    // the student would stand. It is yellow so it is not taken for a student's own ring.
    const EMPTY_SLOT_RING_Y = -4
    const TARGET_RING = '#ffe94a'
    const TARGET_EDGE = '#1b1712'
    const restingY = $derived(recruiting ? STUDENT_RISE - TOKEN_HEIGHT : EMPTY_SLOT_RING_Y)

    let hoveredKey: string | undefined = $state()

    function targetKey({ village, masterType }: Placement): string {
        return `${village}-${masterType}`
    }

    function choose(target: Placement) {
        hoveredKey = undefined
        session.chooseSlot(target)
    }
</script>

{#each targets as target (targetKey(target))}
    {@const foot = tokenFoot(target.village, target.masterType, rank)}
    {@const hovered = hoveredKey === targetKey(target)}
    <g
        class="target"
        role="button"
        tabindex="0"
        aria-label="{recruiting ? 'Recruit a' : 'Install the'} {DisciplineNames[
            target.masterType
        ]} {recruiting ? 'student' : 'master'} in village {target.village + 1}"
        transform="translate({foot.x} {foot.y})"
        onclick={() => choose(target)}
        onkeydown={pressOnKey(() => choose(target))}
        onpointerenter={(event) => {
            if (event.pointerType === 'mouse') hoveredKey = targetKey(target)
        }}
        onpointerleave={() => (hoveredKey = undefined)}
        onfocus={() => (hoveredKey = targetKey(target))}
        onblur={() => (hoveredKey = undefined)}
    >
        <circle class="reach" cy={restingY} r={SLOT_RADIUS}></circle>
        {#if hovered}
            <g opacity="0.85"><Token discipline={target.masterType} {tone} {rank} /></g>
        {/if}
        <circle
            class="ring-edge"
            stroke={recruiting ? TARGET_EDGE : tone.outline}
            cy={hovered ? -TOKEN_HEIGHT : restingY}
            r={TOKEN_RADIUS + 1}
        ></circle>
        <circle
            class="ring"
            stroke={recruiting ? TARGET_RING : tone.face}
            cy={hovered ? -TOKEN_HEIGHT : restingY}
            r={TOKEN_RADIUS + 1}
        ></circle>
    </g>
{/each}

<style>
    .target {
        cursor: pointer;
        outline: none;
    }

    .reach {
        fill: transparent;
    }

    .ring-edge {
        fill: none;
        stroke-width: 8;
    }

    .ring {
        fill: none;
        stroke-width: 4.5;
    }

    .target:focus-visible .ring-edge {
        stroke-width: 13;
    }
</style>
