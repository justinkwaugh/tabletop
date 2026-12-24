import { assertExists } from '@tabletop/common'

export enum Region {
    Transcaspian = 'transcaspian',
    Kabul = 'kabul',
    Punjab = 'punjab',
    Persia = 'persia',
    Herat = 'herat',
    Kandahar = 'kandahar'
}

export const REGIONS: readonly Region[] = Object.values(Region)

export const REGION_NAMES: Record<Region, string> = {
    [Region.Transcaspian]: 'Transcaspian',
    [Region.Kabul]: 'Kabul',
    [Region.Punjab]: 'Punjab',
    [Region.Persia]: 'Persia',
    [Region.Herat]: 'Herat',
    [Region.Kandahar]: 'Kandahar'
}

export enum Connection {
    TranscaspianKabul = 'transcaspian-kabul',
    KabulPunjab = 'kabul-punjab',
    TranscaspianPersia = 'transcaspian-persia',
    TranscaspianHerat = 'transcaspian-herat',
    KabulHerat = 'kabul-herat',
    KabulKandahar = 'kabul-kandahar',
    PunjabKandahar = 'punjab-kandahar',
    PersiaHerat = 'persia-herat',
    HeratKandahar = 'herat-kandahar'
}

export const CONNECTIONS: readonly Connection[] = Object.values(Connection)

export const CONNECTION_ENDS: Record<Connection, readonly [Region, Region]> = {
    [Connection.TranscaspianKabul]: [Region.Transcaspian, Region.Kabul],
    [Connection.KabulPunjab]: [Region.Kabul, Region.Punjab],
    [Connection.TranscaspianPersia]: [Region.Transcaspian, Region.Persia],
    [Connection.TranscaspianHerat]: [Region.Transcaspian, Region.Herat],
    [Connection.KabulHerat]: [Region.Kabul, Region.Herat],
    [Connection.KabulKandahar]: [Region.Kabul, Region.Kandahar],
    [Connection.PunjabKandahar]: [Region.Punjab, Region.Kandahar],
    [Connection.PersiaHerat]: [Region.Persia, Region.Herat],
    [Connection.HeratKandahar]: [Region.Herat, Region.Kandahar]
}

export function connectionsOf(region: Region): Connection[] {
    return CONNECTIONS.filter((connection) => CONNECTION_ENDS[connection].includes(region))
}

export function connectionBetween(from: Region, to: Region): Connection | undefined {
    if (from === to) return undefined
    return connectionsOf(from).find((connection) => CONNECTION_ENDS[connection].includes(to))
}

export function farEnd(connection: Connection, region: Region): Region {
    const end = CONNECTION_ENDS[connection].find((candidate) => candidate !== region)
    assertExists(end, 'A connection has two ends')
    return end
}

export function neighborsOf(region: Region): Region[] {
    return connectionsOf(region).map((connection) => farEnd(connection, region))
}

export function connectionName(connection: Connection): string {
    const [from, to] = CONNECTION_ENDS[connection]
    return `${REGION_NAMES[from]}–${REGION_NAMES[to]}`
}
