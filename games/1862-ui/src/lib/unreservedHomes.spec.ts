import { readFileSync } from 'node:fs'
import { company1862, outOfPlayCompanyIds, type State1862 } from '@tabletop/1862'
import { createMapDrawing, MapScene } from '@tabletop/18xx-ui'
import { render } from 'svelte/server'
import { expect, it } from 'vitest'
import { MapView1862 } from './mapView.js'
import { unreservedHomes } from './unreservedHomes.js'

function scenario(name: string): State1862 {
    return JSON.parse(readFileSync(new URL(`../scenarios/${name}.json`, import.meta.url), 'utf8'))
        .state
}
const homeIds = (state: State1862) => unreservedHomes(state).map((home) => home.companyId)

it('shows each home until its own station stands there', () => {
    const state = scenario('london-link')
    expect(homeIds(state)).toContain('ENR')
    expect(homeIds(state)).not.toContain('EUR')
    state.stations.push({
        id: 'ENR:home',
        companyId: 'ENR',
        status: 'placed',
        position: { locationId: company1862('ENR').home, nodeId: 'city', slot: 0 }
    })
    expect(homeIds(state)).not.toContain('ENR')
})

it('shows no home for a company out of play or closed', () => {
    const state = scenario('stock-round')
    const out = outOfPlayCompanyIds(state)
    expect(out).toHaveLength(4)
    const [closed] = state.companies.filter((company) => !company.started)
    closed.closed = true
    for (const companyId of [...out, closed.id]) expect(homeIds(state)).not.toContain(companyId)
})

it('shows no home for a company that cannot start because the LNER has formed (§10.3)', () => {
    const state = scenario('stock-round')
    const [reset] = state.companies.filter((company) => !company.started)
    expect(homeIds(state)).toContain(reset.id)
    state.lner = { certificateLimit: 7 }
    expect(homeIds(state)).not.toContain(reset.id)
})

it('titles a shown home as a home rather than a reservation', () => {
    const scene = createMapDrawing(
        MapView1862.map,
        { tileSet: MapView1862.tileSet, inventory: MapView1862.tileSet.createInventory() },
        MapView1862
    )
    const { body } = render(MapScene, {
        props: {
            scene,
            stationAppearances: MapView1862.stations,
            reservations: [
                { companyId: 'ENR', locationId: 'F3', nodeId: 'city', unreserved: true },
                { companyId: 'WF', locationId: 'E4', nodeId: 'city' }
            ]
        }
    })
    expect(body).toContain('Home of ENR')
    expect(body).toContain('Reserved for W&amp;F')
})
