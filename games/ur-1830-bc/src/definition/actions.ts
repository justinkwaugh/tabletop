export enum ActionType {
    // Dividing the independent nations.
    AcquireNation = 'AcquireNation',
    OfferForNation = 'OfferForNation',
    PassNations = 'PassNations',
    BidForNation = 'BidForNation',
    DeclineNation = 'DeclineNation',
    SettleNation = 'SettleNation',
    EndPassRound = 'EndPassRound',
    GrantPrimogeniture = 'GrantPrimogeniture',
    // Settlement phase.
    BuyLand = 'BuyLand',
    SellLand = 'SellLand',
    UseDer = 'UseDer',
    DissolveBarahshum = 'DissolveBarahshum',
    BidPrimogeniture = 'BidPrimogeniture',
    PassSettlement = 'PassSettlement',
    EndSettlementTurn = 'EndSettlementTurn',
    EndSettlement = 'EndSettlement',
    // Development phase.
    PayTribute = 'PayTribute',
    DigCanal = 'DigCanal',
    SkipEridu = 'SkipEridu',
    KeepBarahshum = 'KeepBarahshum',
    BuyCard = 'BuyCard',
    DissolveCalah = 'DissolveCalah',
    ProposeAssimilation = 'ProposeAssimilation',
    AnswerRequest = 'AnswerRequest',
    EndStateTurn = 'EndStateTurn',
    Revolt = 'Revolt',
    // Rainy season.
    FlowWater = 'FlowWater',
    DistributeWater = 'DistributeWater',
    CollectHarvests = 'CollectHarvests',
    UseHarvest = 'UseHarvest',
    RaisePrices = 'RaisePrices'
}
