import type { RouteMedium } from '@tabletop/feudum'

export interface RouteLook {
    readonly ink: string
    readonly width: number
    readonly dash?: string
    readonly cap: 'round' | 'butt'
}

export const LitRouteLooks: Record<RouteMedium, RouteLook> = {
    road: { ink: 'var(--feudum-accent)', width: 6, cap: 'round' },
    ship: { ink: 'var(--feudum-route-ship)', width: 6, cap: 'round' },
    submersible: { ink: 'var(--feudum-route-submersible)', width: 6, dash: '20 9', cap: 'butt' },
    'flying-machine': { ink: 'var(--feudum-route-flying)', width: 7, dash: '0.1 13', cap: 'round' },
    ferry: { ink: 'var(--feudum-route-ferry)', width: 6, dash: '11 7', cap: 'butt' }
}
