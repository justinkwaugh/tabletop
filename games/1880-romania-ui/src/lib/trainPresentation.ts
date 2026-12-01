const Yellow = '#ffdf00'
const Green = '#5ab67e'
const Brown = '#bd865e'
const Gray = '#9c9c9c'

// Each train in the color of the phase letter it starts (§VII.3.11): A yellow, B green, C brown
// and D gray; the restored 2-train as the 2-train it was, the tender as REMAR's own.
export const TrainColorsRomania: Readonly<Record<string, string>> = {
    '2': Yellow,
    '2+2': Yellow,
    '3': Green,
    '3+3': Green,
    '4': Brown,
    '4+4': Brown,
    '6': Gray,
    '6E': Gray,
    '8': Gray,
    '8E': Gray,
    '2R': Yellow,
    tender: '#7a7a7a'
}

export const PhaseColorsRomania: Readonly<Record<string, string>> = {
    A1: Yellow,
    A2: Yellow,
    B1: Green,
    B2: Green,
    C1: Brown,
    C2: Brown,
    D1: Gray,
    D2: Gray,
    D3: Gray,
    D4: Gray
}
