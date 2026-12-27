export enum ActionType {
    PlaceFirstCity = 'placeFirstCity',
    StartRound = 'startRound',

    Build = 'build',
    ManBuilding = 'manBuilding',
    RecallMan = 'recallMan',
    ClearGraves = 'clearGraves',
    RazeCathedral = 'razeCathedral',
    Rearrange = 'rearrange',
    TradeWithBank = 'tradeWithBank',
    OfferTrade = 'offerTrade',
    WithdrawOffer = 'withdrawOffer',
    AcceptOffer = 'acceptOffer',
    DeclineOffer = 'declineOffer',
    FinishCities = 'finishCities',
    RevealCities = 'revealCities',
    SetOrderOfPlay = 'setOrderOfPlay',

    BuildProducer = 'buildProducer',
    BuildInn = 'buildInn',
    BuildCity = 'buildCity',
    CleanLand = 'cleanLand',
    EndFieldTurn = 'endFieldTurn',

    SpoilGoods = 'spoilGoods',
    StoreGoods = 'storeGoods',
    OrderHarvest = 'orderHarvest',
    Harvest = 'harvest',
    Explore = 'explore',
    SkipExploring = 'skipExploring',

    SufferFamine = 'sufferFamine',
    PlaceGraves = 'placeGraves',
    RaiseFamine = 'raiseFamine',
    PlacePollution = 'placePollution',
    CheckVictory = 'checkVictory'
}
