use super::*;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};

#[derive(Deserialize)]
pub(super) struct Policy {
    shared_track: bool,
    pay_once: bool,
    payment_groups: Vec<usize>,
    connectivity: Option<Connectivity>,
    minimum_cities: usize,
    coordinates: Vec<Coordinates>,
    bonus_per_hex: i32,
    end_rates: Vec<i32>,
    offboard_distance: bool,
    #[serde(default)]
    matched_ends: Option<MatchedEnds>,
}

/// Off-boards with no value of their own, each worth to a route the best of its other stops, an
/// off-board's value counted so many times; a route's other matched ends are worth nothing to it.
#[derive(Deserialize)]
pub(super) struct MatchedEnds {
    stops: Vec<bool>,
    offboard_multiple: i32,
}

impl MatchedEnds {
    pub(super) fn at(&self, stop: usize) -> bool {
        self.stops[stop]
    }

    pub(super) fn count(&self, stops: &[usize]) -> i32 {
        stops.iter().filter(|&&stop| self.at(stop)).count() as i32
    }

    /// What each matched end of a route that calls at the stops is worth to its train: the most
    /// where they are only some of those it may call at.
    pub(super) fn value(&self, stops: &[Stop], train: &Train, called: &[usize]) -> i32 {
        called
            .iter()
            .map(|&id| match stops[id].offboard() {
                true => train.revenues[id] * self.offboard_multiple,
                false => train.revenues[id],
            })
            .max()
            .unwrap_or(0)
    }
}

pub(super) fn matched_ends(problem: &Problem) -> Option<&MatchedEnds> {
    problem.fleet.as_ref()?.matched_ends.as_ref()
}

#[derive(Deserialize)]
struct Connectivity {
    root: Option<usize>,
    stops: Vec<bool>,
}

#[derive(Deserialize, Clone, Copy)]
struct Coordinates {
    q: i32,
    r: i32,
}

impl Coordinates {
    fn distance(self, other: Self) -> i32 {
        let q = self.q - other.q;
        let r = self.r - other.r;
        q.abs().max(r.abs()).max((q + r).abs())
    }
}

#[derive(Deserialize, PartialEq)]
pub(super) struct TrainPolicy {
    paying: Vec<bool>,
    limited: Vec<bool>,
    paying_limit: Option<usize>,
    hex_subsidy: i32,
    /// Stops that pay the train whatever the fleet's other trains count there; none where empty.
    #[serde(default)]
    repeats: Vec<bool>,
    freight: Option<Freight>,
}

impl TrainPolicy {
    fn repeats(&self, stop: usize) -> bool {
        self.repeats.get(stop) == Some(&true)
    }
}

#[derive(Deserialize, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Freight {
    Required,
    Optional,
}

pub(super) fn validate(problem: &Problem) -> Result<(), String> {
    let Some(policy) = &problem.fleet else {
        return if problem.trains.iter().any(|train| train.fleet.is_some()) {
            Err("Fleet train requires fleet policy".into())
        } else {
            Ok(())
        };
    };
    let n = problem.stops.len();
    if policy.payment_groups.len() != n
        || policy.payment_groups.iter().any(|&group| group >= n)
        || policy.end_rates.len() != n
        || policy.coordinates.len() != problem.hex_bonuses.len()
        || policy.connectivity.as_ref().is_some_and(|connection| {
            connection.stops.len() != n || connection.root.is_some_and(|root| root >= n)
        })
        || policy.bonus_per_hex < 0
        || policy.end_rates.iter().any(|&rate| rate < 0)
        || problem.longest_route_bonus_per_stop != 0
        || problem.hex_bonuses.iter().any(|&amount| amount != 0)
    {
        return Err("Invalid fleet policy".into());
    }
    let matched = policy.matched_ends.as_ref();
    if matched.is_some_and(|matched| {
        matched.stops.len() != n
            || matched.offboard_multiple < 1
            || (0..n).any(|stop| matched.at(stop) && !problem.stops[stop].offboard())
    }) {
        return Err("Invalid matched ends".into());
    }
    for train in &problem.trains {
        let Some(fleet) = &train.fleet else {
            return Err("Fleet requires a policy for each train".into());
        };
        if fleet.paying.len() != n
            || fleet.limited.len() != n
            || fleet.paying_limit == Some(0)
            || fleet.hex_subsidy < 0
            || (!fleet.repeats.is_empty() && fleet.repeats.len() != n)
            || (0..n).any(|stop| {
                fleet.repeats(stop)
                    && (fleet.freight.is_some()
                        || fleet.paying_limit.is_some() && fleet.limited[stop])
            })
            || matched.is_some_and(|matched| {
                fleet.freight.is_some()
                    || (0..n).any(|stop| matched.at(stop) && train.revenues[stop] != 0)
                    // Who counts a stop runs share sets what a matched end is worth, which the
                    // search weighs by the route's variants: their ends must be the train's own.
                    || policy.pay_once
                        && (0..n).any(|stop| matched.at(stop))
                        && (fleet.paying_limit.is_some()
                            || train.subsidizes()
                            || (0..n).any(|stop| matched.at(stop) && !fleet.repeats(stop)))
            })
            || train.scores_payments()
            || train.first_bonus.iter().any(|&amount| amount != 0)
        {
            return Err("Unsupported fleet train policy".into());
        }
    }
    Ok(())
}

/// Room left under `i32::MAX` for the search's sums of bounds over its units.
const WEIGHED_AMOUNT_LIMIT: i64 = (i32::MAX / 16) as i64;

/// What the search counts a pound of revenue and a pound of subsidy as.
pub(super) struct Weights {
    revenue: i32,
    subsidy: i32,
}

impl Weights {
    pub(super) fn unweigh(&self, solution: Solution) -> Solution {
        let unweigh = |revenue: i32, subsidy: i32| {
            debug_assert!(revenue % self.revenue == 0 && subsidy % self.subsidy == 0);
            (revenue / self.revenue, subsidy / self.subsidy)
        };
        let (revenue, subsidy) = unweigh(solution.revenue, solution.subsidy);
        Solution {
            revenue,
            subsidy,
            levels: solution
                .levels
                .into_iter()
                .map(|level| {
                    let (revenue, subsidy) = unweigh(level.revenue, level.subsidy);
                    Level {
                        revenue,
                        subsidy,
                        ..level
                    }
                })
                .collect(),
            ..solution
        }
    }
}

/// Of fleets earning the same in all, the search is to keep the one paying more revenue, as a
/// train's own choice of stops does. A pound of subsidy counts one less than a pound of revenue,
/// which counts one more than the most subsidy a fleet can earn, so the best total still wins.
/// Where subsidy levels are asked for, revenue comes first: a pound of subsidy counts one, so it
/// only settles ties, and the floor on a level's subsidy is in pounds.
/// Scales every amount `validate` lets a fleet problem carry. None where nothing pays a subsidy,
/// or where the weighed amounts could overflow.
pub(super) fn weigh_revenue_over_subsidy(problem: &mut Problem) -> Option<Weights> {
    let hexes = problem.hex_bonuses.len() as i64;
    let policy = problem.fleet.as_mut()?;
    let sum = |amounts: &[i32]| amounts.iter().map(|&amount| i64::from(amount)).sum::<i64>();
    let hex_subsidy = problem
        .trains
        .iter()
        .filter_map(|train| train.fleet.as_ref())
        .map(|fleet| i64::from(fleet.hex_subsidy))
        .max()
        .unwrap_or(0);
    let subsidy = problem
        .trains
        .iter()
        .map(|train| sum(&train.subsidies))
        .sum::<i64>()
        + hex_subsidy * hexes;
    if subsidy == 0 {
        return None;
    }
    // A route's two ends may be matched to the dearest of its stops.
    let matched_most = policy
        .matched_ends
        .as_ref()
        .map_or(0, |matched| 2 * i64::from(matched.offboard_multiple));
    let revenue = problem
        .trains
        .iter()
        .map(|train| (1 + matched_most).saturating_mul(sum(&train.revenues)))
        .sum::<i64>()
        + problem.trains.len() as i64 * policy.most_chain_bonus();
    let weight = subsidy + 1;
    if (revenue + subsidy).saturating_mul(weight) > WEIGHED_AMOUNT_LIMIT {
        return None;
    }
    let weights = Weights {
        revenue: weight as i32,
        subsidy: if problem.subsidy_levels {
            1
        } else {
            subsidy as i32
        },
    };
    policy.bonus_per_hex *= weights.revenue;
    for rate in &mut policy.end_rates {
        *rate *= weights.revenue;
    }
    for train in &mut problem.trains {
        for amount in &mut train.revenues {
            *amount *= weights.revenue;
        }
        for amount in &mut train.subsidies {
            *amount *= weights.subsidy;
        }
        if let Some(fleet) = &mut train.fleet {
            fleet.hex_subsidy *= weights.subsidy;
        }
    }
    Some(weights)
}

impl Policy {
    /// At least what `Fleet::bonus` pays one chain between any two ends.
    fn most_chain_bonus(&self) -> i64 {
        let rate = self
            .end_rates
            .iter()
            .copied()
            .fold(self.bonus_per_hex, i32::max);
        let span = |axis: fn(&Coordinates) -> i32| {
            let values = self.coordinates.iter().map(axis);
            values.clone().max().unwrap_or(0) - values.min().unwrap_or(0)
        };
        let distance = span(|at| at.q)
            .max(span(|at| at.r))
            .max(span(|at| at.q + at.r));
        i64::from(rate) * i64::from(distance + 1)
    }
}

/// Whether a fleet earns what its routes earn each alone, a route what the search for it found:
/// every stop pays each train that calls there, or the only train, and nothing is paid for hexes
/// or to chains. The fleet policy then only keeps routes from running together.
pub(super) fn additive(problem: &Problem) -> bool {
    subadditive(problem)
        && (problem.trains.len() == 1
            || problem
                .fleet
                .as_ref()
                .is_some_and(|policy| !policy.pay_once))
}

/// Whether a fleet earns at most what its routes earn each alone, a route what the search for it
/// found: it may pay a stop once among its trains, and is otherwise additive.
fn subadditive(problem: &Problem) -> bool {
    let Some(policy) = &problem.fleet else {
        return false;
    };
    let mut groups = policy.payment_groups.clone();
    groups.sort_unstable();
    groups.dedup();
    groups.len() == policy.payment_groups.len()
        && problem.trains.iter().all(|train| {
            train.revenues.iter().all(|&amount| amount >= 0)
                && train.fleet.as_ref().is_some_and(|fleet| {
                    fleet.freight.is_none()
                        && fleet.hex_subsidy == 0
                        && fleet.paying_limit.is_none()
                        && fleet.paying.iter().all(|&paying| paying)
                })
        })
}

/// The stop a lone train's route must run through to stand as a fleet.
pub(super) fn root(problem: &Problem) -> Option<usize> {
    problem.fleet.as_ref()?.connectivity.as_ref()?.root
}

pub(super) fn allowed_shape(network: Network<'_>, walking: &[usize], start: usize) -> bool {
    let Some(policy) = &network.problem.fleet else {
        return true;
    };
    std::iter::once(start)
        .chain(walking.iter().map(|&id| network.connections[id].to))
        .filter(|&id| network.problem.stops[id].city)
        .count()
        >= policy.minimum_cities
}

#[derive(Clone, Copy, Hash, PartialEq, Eq, PartialOrd, Ord)]
struct End {
    stop: usize,
    hex: usize,
    offboard: bool,
}

type Bits = Vec<u64>;

fn bits(len: usize) -> Bits {
    vec![0; len.div_ceil(64)]
}

fn mark(bits: &mut [u64], index: usize) {
    bits[index / 64] |= 1 << (index % 64);
}

fn bit(bits: &[u64], index: usize) -> bool {
    bits[index / 64] >> (index % 64) & 1 == 1
}

fn within(inner: &[u64], outer: &[u64]) -> bool {
    inner
        .iter()
        .zip(outer)
        .all(|(inner, outer)| inner & !outer == 0)
}

fn meet(a: &[u64], b: &[u64]) -> bool {
    a.iter().zip(b).any(|(a, b)| a & b != 0)
}

fn join(into: &mut [u64], from: &[u64]) {
    for (into, from) in into.iter_mut().zip(from) {
        *into |= from;
    }
}

/// The amount `list`, sorted by item, pays for `item`.
fn amount(list: &[(usize, i32)], item: usize) -> i32 {
    list.binary_search_by_key(&item, |&(item, _)| item)
        .map_or(0, |index| list[index].1)
}

/// Raises what `list` pays for `item` to `value`.
fn raise(list: &mut Vec<(usize, i32)>, item: usize, value: i32) {
    if value <= 0 {
        return;
    }
    match list.binary_search_by_key(&item, |&(item, _)| item) {
        Ok(index) => list[index].1 = list[index].1.max(value),
        Err(index) => list.insert(index, (item, value)),
    }
}

/// One way to run a unit of the fleet: a route for one train, or a chain of freight routes.
///
/// `cover` is what the routes pay that another route could pay instead, as (item, amount) by item;
/// the items are the payment groups, then the hexes, then the pairs of payment groups that chains
/// run between, and each pays its best amount once across the fleet. `add` is everything else:
/// every stop and every chain's distance bonus when those pay per train. Scoring a fleet is then a
/// sum of `add` plus a weighted cover, which is what lets the search bound a unit by its best
/// remaining gain.
#[derive(Clone)]
struct Choice {
    add: i32,
    cover: Vec<(usize, i32)>,
    /// Payments that count against the train's paying limit, until `settled` picks among them.
    offers: Vec<(usize, i32)>,
    /// A freight route's ends, while it can still be chained.
    ends: Option<[End; 2]>,
    /// The connectivity stops the routes visit, and whether they visit the root.
    reach: Bits,
    root: bool,
    /// Each route's own reach, when the routes of a chain do not all meet each other.
    parts: Vec<(Bits, bool)>,
    resources: Bits,
    /// What the routes' stops pay the treasury, part of `add`.
    subsidy: i32,
    /// The blocked cities and towns the routes run through.
    passes: u32,
    /// The (profile, source candidate) of each route.
    members: Vec<(usize, usize)>,
}

/// One way of calling at a route's passable stops, where subsidy levels are asked for: what it
/// adds and pays the treasury, the route's choice in its class, and the passable stops it passes
/// (bit `i` for the `i`th of `Train::passable`). The route's own choice is kept once for all its
/// ways, which is what lets a long listing's ways fit the memory.
#[derive(Clone, Copy)]
pub(super) struct Way {
    pub(super) add: i32,
    pub(super) subsidy: i32,
    pub(super) choice: u32,
    pub(super) passed: u64,
}

/// The memory a way takes beside its route's choice.
const WAY_BYTES: usize = std::mem::size_of::<Way>();

impl Choice {
    fn weight(&self) -> i32 {
        self.add
            + self.cover.iter().map(|&(_, amount)| amount).sum::<i32>()
            + self.offers.iter().map(|&(_, amount)| amount).sum::<i32>()
    }

    /// The memory the choice takes.
    fn bytes(&self) -> usize {
        let words = self.reach.len() * (1 + self.parts.len()) + self.resources.len();
        std::mem::size_of::<Choice>()
            + 16 * (self.cover.len() + self.offers.len() + self.members.len())
            + 8 * words
            + (5 + self.parts.len()) * ALLOCATION
    }

    /// Whether running `self` in place of `other` can never score less or break a fleet: it pays
    /// at least as much everywhere, reaches every stop `other` connects through, and uses no
    /// track `other` leaves free.
    fn covers(&self, other: &Choice) -> bool {
        self.add >= other.add
            && self.passes <= other.passes
            && self.ends == other.ends
            && (self.root || !other.root)
            && self.parts.is_empty()
            && other.parts.is_empty()
            && within(&other.reach, &self.reach)
            && within(&self.resources, &other.resources)
            && other
                .cover
                .iter()
                .all(|&(item, value)| amount(&self.cover, item) >= value)
            && other.offers.iter().all(|&(item, value)| {
                amount(&self.cover, item) >= value || amount(&self.offers, item) >= value
            })
    }
}

/// One choice covers another only from before it, so the order that lets the most be dropped
/// has those worth most first, and of those the ones that reach most.
fn ranked(mut choices: Vec<Choice>) -> Vec<Choice> {
    choices.sort_by_cached_key(|choice| {
        let reach: u32 = choice.reach.iter().map(|word| word.count_ones()).sum();
        std::cmp::Reverse((choice.weight(), reach))
    });
    choices
}

/// Drops the choices another one covers. A covered choice left in costs the search time, never
/// its answer, so past the deadline the rest are kept as they are.
fn prune(choices: Vec<Choice>, deadline: f64) -> Vec<Choice> {
    let mut kept: Vec<Choice> = vec![];
    let mut choices = ranked(choices).into_iter();
    for (rank, choice) in choices.by_ref().enumerate() {
        if !kept.iter().any(|other| other.covers(&choice)) {
            kept.push(choice);
        }
        if rank.is_multiple_of(64) && milliseconds() >= deadline {
            break;
        }
    }
    kept.extend(choices);
    kept
}

/// Drops the choices another one that reaches the same stops covers, for routes that keep to
/// their own track: one that reaches more on no more track is too rare to look for among them
/// all, and a covered choice left in costs the search time, never its answer. Where runs need
/// not meet, the stops reached are those that pay.
fn prune_alike(choices: Vec<Choice>, connected: bool, deadline: f64) -> Vec<Choice> {
    let choices = ranked(choices);
    let mut alike: Vec<(u64, usize)> = choices
        .iter()
        .enumerate()
        .map(|(rank, choice)| {
            let mut hash = std::collections::hash_map::DefaultHasher::new();
            (&choice.reach, &choice.ends).hash(&mut hash);
            if !connected {
                let items = choice.cover.iter().chain(&choice.offers);
                items.for_each(|(item, _)| item.hash(&mut hash));
            }
            (hash.finish(), rank)
        })
        .collect();
    alike.sort_unstable();
    let mut covered = vec![false; choices.len()];
    for (index, group) in alike.chunk_by(|a, b| a.0 == b.0).enumerate() {
        if index.is_multiple_of(64) && milliseconds() >= deadline {
            break;
        }
        for (place, &(_, rank)) in group.iter().enumerate() {
            covered[rank] = group[..place]
                .iter()
                .any(|&(_, other)| !covered[other] && choices[other].covers(&choices[rank]));
        }
    }
    choices
        .into_iter()
        .zip(covered)
        .filter_map(|(choice, covered)| (!covered).then_some(choice))
        .collect()
}

/// The ways a route can spend its train's paying limit, each a choice with nothing left to settle.
fn settled(choice: &Choice, limit: Option<usize>, into: &mut Vec<Choice>) {
    let count = choice.offers.len();
    let limit = limit.unwrap_or(count).min(count);
    let mut picked: Vec<usize> = (0..limit).collect();
    loop {
        let mut settled = Choice {
            offers: vec![],
            ..choice.clone()
        };
        for &index in &picked {
            let (item, value) = choice.offers[index];
            raise(&mut settled.cover, item, value);
        }
        into.push(settled);
        // The next combination of `limit` offers, in lexicographic order.
        let Some(position) =
            (0..limit).rfind(|&position| picked[position] < count - limit + position)
        else {
            return;
        };
        picked[position] += 1;
        for later in position + 1..limit {
            picked[later] = picked[later - 1] + 1;
        }
    }
}

/// The trains of one unit, as their profiles in order, and the profile of the optional freight
/// train that joins a chain of required ones.
type Block = (Vec<usize>, Option<usize>);

/// How many ways a route can spend a paying limit of `limit` on its offers.
fn variants(choice: &Choice, limit: Option<usize>) -> usize {
    let count = choice.offers.len();
    let limit = limit.unwrap_or(count).min(count);
    (0..limit).fold(1usize, |ways, picked| {
        ways.saturating_mul(count - picked) / (picked + 1)
    })
}

/// The freight routes that end at each stop, as (route, which end).
fn ends_at(routes: &[Choice], stops: usize) -> Vec<Vec<(usize, usize)>> {
    let mut ending = vec![vec![]; stops];
    for (index, route) in routes.iter().enumerate() {
        for (which, end) in route.ends.unwrap().iter().enumerate() {
            ending[end.stop].push((index, which));
        }
    }
    ending
}

/// The fleet being routed: what each profile of train can run, and the best fleet found so far.
struct Fleet<'a> {
    network: Network<'a>,
    policy: &'a Policy,
    /// The trains of each profile, which share one list of source candidates.
    profiles: Vec<Vec<usize>>,
    /// Each freight profile's distinct routes, kept apart by their ends for chaining.
    runs: Vec<Vec<Choice>>,
    /// The choices of each kind of unit: one train of each profile first, then each chain built.
    classes: Vec<Vec<Choice>>,
    /// The class of each chain built, by its trains' profiles and the optional train anchoring it.
    chains: HashMap<Block, usize>,
    /// The runs of each freight profile that end at each stop, as (run, which end).
    ending: Vec<Vec<Vec<(usize, usize)>>>,
    /// Each freight profile's runs reduced to their ends, one for each pair of ends, and the same
    /// index by stop; a chain of these scores at least what the chains of runs between those ends do.
    sketches: Vec<Vec<Choice>>,
    sketched: Vec<Vec<Vec<(usize, usize)>>>,
    outlines: HashMap<Block, usize>,
    /// The item of each pair of payment groups a chain runs between, made when one first does.
    pairs: RefCell<HashMap<[usize; 2], usize>>,
    /// The connectivity stops, as bits.
    flagged: Bits,
    /// Where subsidy levels are asked for, the least subsidy the fleet's stops must pay; each
    /// route is then a choice for each way of calling at its passable stops.
    minimum: Option<i32>,
    /// Where subsidy levels are asked for, the ways of each profile's class, by class.
    ways: Vec<Vec<Way>>,
    best: Vec<(usize, usize)>,
    /// The passable stops each route of `best` passes, as its way names them, in the same order.
    best_passed: Vec<u64>,
    score: Score,
    deadline: f64,
    expansions: u64,
    exhausted: bool,
    limited: bool,
    budget: usize,
}

#[derive(Clone, Copy, Default)]
struct Score {
    revenue: i32,
    subsidy: i32,
}

impl Score {
    fn total(self) -> i32 {
        self.revenue + self.subsidy
    }
}

/// The candidates a fleet may run.
#[derive(Clone, Copy)]
enum Runnable<'r> {
    /// By train, so many of its first candidates; all of a train's where none is given.
    Leading(&'r [usize]),
    /// Just these (profile, source candidate) routes.
    Only(&'r [(usize, usize)]),
}

impl<'a> Fleet<'a> {
    fn new(
        network: Network<'a>,
        sources: &[Rc<Candidates>],
        runnable: Runnable<'_>,
        minimum: Option<i32>,
        subsidy_floors: &[i32],
        deadline: f64,
        budget: usize,
    ) -> Self {
        let problem = network.problem;
        let policy = problem.fleet.as_ref().unwrap();
        let mut profiles: Vec<Vec<usize>> = vec![];
        for train in 0..problem.trains.len() {
            match profiles
                .iter_mut()
                .find(|profile| Rc::ptr_eq(&sources[profile[0]], &sources[train]))
            {
                Some(profile) => profile.push(train),
                None => profiles.push(vec![train]),
            }
        }
        let mut flagged = bits(problem.stops.len());
        if let Some(connectivity) = &policy.connectivity {
            for stop in 0..problem.stops.len() {
                if connectivity.stops[stop] {
                    mark(&mut flagged, stop);
                }
            }
        }
        let mut fleet = Self {
            network,
            policy,
            runs: profiles.iter().map(|_| vec![]).collect(),
            classes: vec![],
            chains: HashMap::new(),
            ending: profiles.iter().map(|_| vec![]).collect(),
            sketches: profiles.iter().map(|_| vec![]).collect(),
            sketched: profiles.iter().map(|_| vec![]).collect(),
            outlines: HashMap::new(),
            pairs: RefCell::new(HashMap::new()),
            flagged,
            minimum,
            ways: vec![],
            best: vec![],
            best_passed: vec![],
            score: Score::default(),
            deadline,
            expansions: 0,
            exhausted: false,
            limited: false,
            budget,
            profiles,
        };
        let paths = problem.arcs.iter().map(|arc| arc.path + 1).max();
        let mut path_hex = vec![0; paths.unwrap_or(0)];
        for arc in &problem.arcs {
            path_hex[arc.path] = arc.hex;
        }
        for profile in 0..fleet.profiles.len() {
            let source = &sources[fleet.profiles[profile][0]];
            // Every candidate becomes a choice before the covered ones are dropped, so those
            // only borrow the memory the kept ones then take.
            let subsidy_floor = subsidy_floors
                .get(fleet.profiles[profile][0])
                .copied()
                .unwrap_or(i32::MIN);
            let (routes, ways, cut) =
                fleet.routes(profile, source, runnable, subsidy_floor, &path_hex);
            fleet.limited |= cut;
            if fleet.minimum.is_some() {
                // The routes of an additive fleet each pay their own stops and settle nothing:
                // each keeps its ways, the most valuable routes first within an even share of the
                // memory. A route covering another is not looked for: it would have to cover each
                // of the other's ways, and leaving one in costs the search time, never its answer.
                let rest = fleet.budget - fleet.budget / (fleet.profiles.len() - profile);
                let mut count = vec![0; routes.len()];
                for way in &ways {
                    count[way.choice as usize] += 1;
                }
                let fits = (0..routes.len())
                    .find(|&route| {
                        !fleet.spend(1, routes[route].bytes() + count[route] * WAY_BYTES, rest)
                    })
                    .unwrap_or(routes.len());
                let mut routes = routes;
                routes.truncate(fits);
                fleet.ways.push(
                    ways.into_iter()
                        .filter(|way| (way.choice as usize) < fits)
                        .collect(),
                );
                fleet.classes.push(routes);
                continue;
            }
            fleet.ways.push(vec![]);
            // A lone train runs the best route that holds as a fleet, covered by another or not.
            let lone = problem.trains.len() == 1;
            let uncovered = |fleet: &Self, choices| {
                if lone {
                    ranked(choices)
                } else {
                    fleet.uncovered(choices)
                }
            };
            let mut routes = uncovered(&fleet, routes);
            let policy = fleet.train_policy(profile);
            let ways = |route: &Choice| match policy.freight {
                // A freight route is kept as a link for chains and as a run of its own.
                Some(_) => 2,
                None => variants(route, policy.paying_limit),
            };
            // Short of memory, each profile keeps its best routes within an even share of it.
            let rest = fleet.budget - fleet.budget / (fleet.profiles.len() - profile);
            let fits = (0..routes.len())
                .find(|&route| !fleet.spend(ways(&routes[route]), routes[route].bytes(), rest))
                .unwrap_or(routes.len());
            routes.truncate(fits);
            let singles = if policy.freight.is_some() {
                let singles = (0..routes.len())
                    .filter_map(|run| {
                        let ends = routes[run].ends.unwrap();
                        fleet.chained(&[&routes[run]], [(profile, ends[0]), (profile, ends[1])])
                    })
                    .collect();
                let mut sketches: Vec<Choice> = vec![];
                let mut between: HashMap<[End; 2], usize> = HashMap::new();
                for route in &routes {
                    let sketch = *between.entry(route.ends.unwrap()).or_insert_with(|| {
                        sketches.push(Choice {
                            cover: vec![],
                            reach: bits(0),
                            root: false,
                            resources: bits(0),
                            passes: 0,
                            members: vec![],
                            ..route.clone()
                        });
                        sketches.len() - 1
                    });
                    sketches[sketch].add = sketches[sketch].add.max(route.add);
                    for &(item, value) in &route.cover {
                        raise(&mut sketches[sketch].cover, item, value);
                    }
                }
                for sketch in &sketches {
                    fleet.spend(1, sketch.bytes(), 0);
                }
                fleet.sketched[profile] = ends_at(&sketches, problem.stops.len());
                fleet.sketches[profile] = sketches;
                fleet.ending[profile] = ends_at(&routes, problem.stops.len());
                fleet.runs[profile] = routes;
                uncovered(&fleet, singles)
            } else if routes.iter().all(|route| route.offers.is_empty()) {
                // With nothing to settle these are the routes as they stand, the covered ones
                // already dropped.
                routes
            } else {
                let mut singles = vec![];
                for route in &routes {
                    settled(route, policy.paying_limit, &mut singles);
                }
                uncovered(&fleet, singles)
            };
            fleet.classes.push(singles);
        }
        fleet
    }

    fn train(&self, profile: usize) -> &'a Train {
        &self.network.problem.trains[self.profiles[profile][0]]
    }

    fn train_policy(&self, profile: usize) -> &'a TrainPolicy {
        self.train(profile).fleet.as_ref().unwrap()
    }

    /// Takes the memory of `count` choices of `bytes` each from the budget, leaving `rest` of it,
    /// or reports the search limited.
    fn spend(&mut self, count: usize, bytes: usize, rest: usize) -> bool {
        let needed = count.saturating_mul(bytes);
        if needed > self.budget - rest {
            self.limited = true;
            return false;
        }
        self.budget -= needed;
        true
    }

    /// Searches again for the best fleet of the same choices, paying at least `minimum`.
    fn restart(&mut self, minimum: Option<i32>) {
        self.minimum = minimum;
        self.score = Score::default();
        self.best.clear();
        self.best_passed.clear();
    }

    /// What each source candidate of a profile offers the fleet: its choice, and where subsidy
    /// levels are asked for, its ways of calling that pay at least `subsidy_floor` (a route with
    /// none left out); and whether the memory left ran out before the last of them.
    fn routes(
        &self,
        profile: usize,
        source: &Candidates,
        runnable: Runnable<'_>,
        subsidy_floor: i32,
        path_hex: &[usize],
    ) -> (Vec<Choice>, Vec<Way>, bool) {
        let network = self.network;
        let problem = network.problem;
        let policy = self.policy;
        let train = self.train(profile);
        let fleet = self.train_policy(profile);
        // A lone train's stops are its own to be paid, as are those its trains repeat.
        let shares_payments = policy.pay_once && !additive(problem);
        let n = problem.stops.len();
        let root = root(problem);
        // Only a hex subsidy and a freight route's offboard ends look at the hexes run through.
        let reads_hexes =
            fleet.hex_subsidy > 0 || fleet.freight.is_some() && policy.offboard_distance;
        let mut routes = vec![];
        let mut ways = vec![];
        let mut left = self.budget;
        // A route with more paying passable stops than its ways of calling can be told apart by
        // runs as the game would call it, and the levels found are then not proved.
        let mut unweighed = false;
        let mut stops: Vec<usize> = vec![];
        let mut hexes: Vec<usize> = vec![];
        let (leading, only) = match runnable {
            Runnable::Leading(by_train) => (by_train.get(self.profiles[profile][0]).copied(), None),
            Runnable::Only(routes) => (None, Some(routes)),
        };
        for (source_id, candidate) in source
            .iter()
            .enumerate()
            .take(leading.unwrap_or(source.len()))
        {
            if only.is_some_and(|only| !only.contains(&(profile, source_id))) {
                continue;
            }
            let connections = || {
                source
                    .connection_ids(candidate)
                    .map(|id| &network.connections[id])
            };
            stops.clear();
            stops.extend(connections().take(1).map(|edge| edge.from));
            stops.extend(connections().map(|edge| edge.to));
            let mut levels = None;
            let called: Vec<usize> = if train.calls_selectively() {
                let required = |(index, &stop): (usize, &usize)| {
                    index == 0 || index == stops.len() - 1 || !train.optional(stop)
                };
                let cost = connections()
                    .map(|edge| train.crossing_cost(edge))
                    .sum::<u32>()
                    + stops
                        .iter()
                        .enumerate()
                        .filter(|&entry| required(entry))
                        .map(|(_, &stop)| train.visit_costs[stop])
                        .sum::<u32>();
                let majors = stops
                    .iter()
                    .enumerate()
                    .filter(|&entry| required(entry))
                    .map(|(_, &stop)| train.majors(stop, &problem.stops[stop]))
                    .sum();
                let calls = train.called(problem, &stops, cost, majors);
                if self.minimum.is_some() {
                    levels = train.call_levels(&stops, cost);
                    unweighed |= levels.is_none();
                }
                stops
                    .iter()
                    .zip(calls)
                    .filter_map(|(&stop, call)| call.then_some(stop))
                    .collect()
            } else {
                stops.clone()
            };
            let subsidy = called.iter().map(|&stop| train.subsidy(stop)).sum::<i32>();
            let passes = stops[1..stops.len() - 1]
                .iter()
                .filter(|&&stop| problem.stops[stop].blocked)
                .count() as u32;
            hexes.clear();
            if reads_hexes {
                hexes.extend(
                    connections()
                        .flat_map(|edge| &edge.paths)
                        .map(|&path| path_hex[path]),
                );
            }
            let end = |stop: usize, first: bool| {
                let node = &problem.stops[stop];
                let offboard = policy.offboard_distance && !node.city && !node.town;
                let hex = if offboard {
                    if first {
                        hexes.iter().copied().find(|&hex| hex != node.hex)
                    } else {
                        hexes.iter().rev().copied().find(|&hex| hex != node.hex)
                    }
                    .unwrap_or(node.hex)
                } else {
                    node.hex
                };
                End {
                    stop,
                    hex,
                    offboard,
                }
            };
            let ends = fleet.freight.map(|_| {
                let mut ends = [end(stops[0], true), end(*stops.last().unwrap(), false)];
                ends.sort_unstable();
                ends
            });
            let mut reach = bits(n);
            for &stop in &stops {
                if bit(&self.flagged, stop) {
                    mark(&mut reach, stop);
                }
            }
            let mut resources = bits(if policy.shared_track {
                0
            } else {
                problem.resource_count
            });
            if !policy.shared_track {
                source
                    .resources(candidate, network)
                    .for_each(|resource| mark(&mut resources, resource));
            }
            let mut cover = vec![];
            if fleet.hex_subsidy > 0 {
                for &hex in &hexes {
                    raise(&mut cover, n + hex, fleet.hex_subsidy);
                }
                for &stop in &stops {
                    raise(&mut cover, n + problem.stops[stop].hex, fleet.hex_subsidy);
                }
            }
            let mut offers = vec![];
            let mut add = 0;
            // Where the route's matched ends would be worth more for a stop another run may
            // take, the payment that stop makes the route worth if it is the route's: one
            // variant of the route each (below).
            let mut anchors: Vec<(usize, i32)> = vec![];
            if fleet.freight.is_none() {
                let mut pay = vec![];
                let mut repeated = vec![];
                let matched = policy
                    .matched_ends
                    .as_ref()
                    .filter(|matched| matched.count(&called) > 0)
                    .map(|matched| {
                        // A matched end is worth only the stops its own train counts: those no
                        // other run can take from it, and those it is given.
                        let shared = |stop: usize| {
                            shares_payments
                                && fleet.paying[stop]
                                && !fleet.repeats(stop)
                                && !matched.at(stop)
                        };
                        let kept: Vec<usize> =
                            called.iter().copied().filter(|&stop| !shared(stop)).collect();
                        let base = matched.value(&problem.stops, train, &kept);
                        let ends = matched.count(&called);
                        for &stop in called.iter().filter(|&&stop| shared(stop)) {
                            let value = matched.value(&problem.stops, train, &[stop]);
                            if value > base {
                                anchors.push((
                                    policy.payment_groups[stop],
                                    train.revenues[stop] + ends * (value - base),
                                ));
                            }
                        }
                        (matched, base)
                    });
                for &stop in &called {
                    if !fleet.paying[stop] {
                        continue;
                    }
                    let value = match matched {
                        Some((matched, value)) if matched.at(stop) => value,
                        _ => train.revenues[stop],
                    };
                    let group = policy.payment_groups[stop];
                    if fleet.limited[stop] && fleet.paying_limit.is_some() {
                        raise(&mut offers, group, value);
                    } else if fleet.repeats(stop) && shares_payments {
                        raise(&mut repeated, group, value);
                    } else {
                        raise(&mut pay, group, value);
                    }
                }
                offers.retain(|&(item, value)| value > amount(&pay, item));
                if shares_payments {
                    add = repeated.iter().map(|&(_, value)| value).sum::<i32>();
                    for (item, value) in pay {
                        raise(&mut cover, item, value);
                    }
                } else {
                    // Stops pay per train, so the route keeps its best offers itself.
                    let mut extra: Vec<_> = offers
                        .iter()
                        .map(|&(item, value)| value - amount(&pay, item))
                        .collect();
                    extra.sort_unstable_by(|a, b| b.cmp(a));
                    add = pay.iter().map(|&(_, value)| value).sum::<i32>()
                        + extra
                            .iter()
                            .take(fleet.paying_limit.unwrap_or(0))
                            .sum::<i32>();
                    offers.clear();
                }
            }
            let route = Choice {
                add: add + subsidy,
                cover,
                offers,
                ends,
                reach,
                root: root.is_some_and(|root| stops.contains(&root)),
                parts: vec![],
                resources,
                subsidy,
                passes,
                members: vec![(profile, source_id)],
            };
            debug_assert!(!additive(problem) || route.add == candidate.revenue);
            debug_assert!(
                !subadditive(problem)
                    || route.weight()
                        + anchors
                            .iter()
                            .map(|&(item, value)| value - amount(&route.cover, item))
                            .fold(0, i32::max)
                        == candidate.revenue
            );
            debug_assert!(anchors.is_empty() || levels.is_none());
            let Some(levels) = levels else {
                if route.subsidy < subsidy_floor {
                    continue;
                }
                // The route once for each stop its matched ends may be worth, given it.
                let variants: Vec<Choice> = if anchors.is_empty() {
                    vec![route]
                } else {
                    anchors
                        .iter()
                        .map(|&(item, value)| {
                            let mut variant = route.clone();
                            raise(&mut variant.cover, item, value);
                            variant
                        })
                        .collect()
                };
                for variant in variants {
                    if variant.bytes() > left {
                        return (routes, ways, true);
                    }
                    left -= variant.bytes();
                    routes.push(variant);
                }
                continue;
            };
            // Each way of calling at the passable stops is a way of the one choice, on the same
            // track; what the stops it must call at pay is the same in each.
            let passable = |stop: &usize| {
                stops[1..stops.len() - 1].contains(stop) && train.calls_by_choice(*stop)
            };
            let (required_add, required_subsidy) = called
                .iter()
                .filter(|stop| !passable(stop))
                .fold((0, 0), |(add, subsidy), &stop| {
                    let paid = train.subsidy(stop);
                    (add + train.revenues[stop] + paid, subsidy + paid)
                });
            debug_assert_eq!(
                levels
                    .iter()
                    .map(|way| way.add)
                    .max()
                    .map(|most| required_add + most),
                Some(route.add)
            );
            let index = routes.len() as u32;
            let kept: Vec<Way> = levels
                .into_iter()
                .map(|way| Way {
                    add: required_add + way.add,
                    subsidy: required_subsidy + way.subsidy,
                    choice: index,
                    ..way
                })
                .filter(|way| way.subsidy >= subsidy_floor)
                .collect();
            if kept.is_empty() {
                continue;
            }
            let bytes = route.bytes() + kept.len() * WAY_BYTES;
            if bytes > left {
                return (routes, ways, true);
            }
            left -= bytes;
            // The choice stands for its ways: worth and paying the most any of them does.
            routes.push(Choice {
                add: kept.iter().map(|way| way.add).max().unwrap_or(route.add),
                subsidy: kept
                    .iter()
                    .map(|way| way.subsidy)
                    .max()
                    .unwrap_or(route.subsidy),
                ..route
            });
            ways.extend(kept);
        }
        (routes, ways, unweighed)
    }

    /// The item that pays for the distance between the payment groups `a` and `z`.
    fn pair(&self, a: usize, z: usize) -> usize {
        let mut pairs = self.pairs.borrow_mut();
        let next = self.network.problem.stops.len() + self.policy.coordinates.len() + pairs.len();
        *pairs.entry([a.min(z), a.max(z)]).or_insert(next)
    }

    /// What a chain between `a` and `z` earns for the distance between them.
    fn bonus(&self, a: End, z: End) -> i32 {
        let policy = self.policy;
        let distance = (policy.coordinates[a.hex].distance(policy.coordinates[z.hex]) - 1
            + i32::from(a.offboard)
            + i32::from(z.offboard))
        .max(0);
        distance
            * policy
                .bonus_per_hex
                .max(policy.end_rates[a.stop])
                .max(policy.end_rates[z.stop])
    }

    /// Running the freight routes `links` as one chain between `ends`, each outer end with the
    /// profile of the train that reaches it; `None` when the routes would share track they may not.
    fn chained(&self, links: &[&Choice], ends: [(usize, End); 2]) -> Option<Choice> {
        let policy = self.policy;
        let bonus = self.bonus(ends[0].1, ends[1].1);
        let mut choice = Choice {
            add: 0,
            cover: vec![],
            offers: vec![],
            ends: None,
            reach: bits(self.network.problem.stops.len()),
            root: false,
            parts: vec![],
            resources: links[0].resources.iter().map(|_| 0).collect(),
            subsidy: 0,
            passes: 0,
            members: vec![],
        };
        let pays = ends.map(|(profile, end)| {
            (
                policy.payment_groups[end.stop],
                self.train(profile).revenues[end.stop].max(0),
            )
        });
        if policy.pay_once {
            for (group, value) in pays {
                raise(&mut choice.cover, group, value);
            }
            // Chains between the same two places pay for the distance once.
            if bonus > 0 {
                raise(&mut choice.cover, self.pair(pays[0].0, pays[1].0), bonus);
            }
        } else if links.len() == 1 && pays[0].0 == pays[1].0 {
            choice.add = bonus + pays[0].1.max(pays[1].1);
        } else {
            choice.add = bonus + pays[0].1 + pays[1].1;
        }
        for link in links {
            if meet(&choice.resources, &link.resources) {
                return None;
            }
            join(&mut choice.resources, &link.resources);
            join(&mut choice.reach, &link.reach);
            choice.root |= link.root;
            choice.add += link.add;
            choice.subsidy += link.subsidy;
            choice.passes += link.passes;
            for &(item, value) in &link.cover {
                raise(&mut choice.cover, item, value);
            }
            choice.members.extend(&link.members);
        }
        // The chain counts as one route for connectivity only when its routes all meet at
        // connectivity stops; a chain can also join at a stop that connects nothing.
        let mut met = vec![0];
        let mut next = 0;
        while next < met.len() {
            let from = met[next];
            next += 1;
            for other in 0..links.len() {
                if !met.contains(&other) && meet(&links[from].reach, &links[other].reach) {
                    met.push(other);
                }
            }
        }
        if met.len() < links.len() {
            choice.parts = links
                .iter()
                .map(|link| (link.reach.clone(), link.root))
                .collect();
        }
        Some(choice)
    }

    /// The class of the unit that runs `block`: the profile's own class for one train, else every
    /// chain its trains can form, built the first time it is asked for.
    fn class(&mut self, block: &Block) -> usize {
        if let [profile] = block.0[..] {
            return profile;
        }
        if let Some(&class) = self.chains.get(block) {
            return class;
        }
        let mut left: Vec<(usize, usize)> = vec![];
        for &profile in &block.0 {
            match left.iter_mut().find(|(other, _)| *other == profile) {
                Some((_, count)) => *count += 1,
                None => left.push((profile, 1)),
            }
        }
        let mut chaining = Chaining {
            left,
            anchor: block.1,
            length: block.0.len(),
            links: vec![],
            order: vec![],
            stops: vec![],
            ends: None,
            steps: 0,
            cut: false,
            late: false,
            room: CHAIN_BATCH,
            budget: self.budget,
            bytes: 0,
            found: vec![],
        };
        self.link(&mut chaining);
        let Chaining {
            cut, late, found, ..
        } = chaining;
        self.limited |= cut && !late;
        self.exhausted |= late;
        let found = self.uncovered(found);
        self.budget -= found
            .iter()
            .map(Choice::bytes)
            .sum::<usize>()
            .min(self.budget);
        let class = self.classes.len();
        self.classes.push(found);
        self.chains.insert(block.clone(), class);
        class
    }

    fn uncovered(&self, choices: Vec<Choice>) -> Vec<Choice> {
        if self.policy.shared_track {
            prune(choices, self.deadline)
        } else {
            prune_alike(choices, self.policy.connectivity.is_some(), self.deadline)
        }
    }

    /// Extends the chain by one route in every way its remaining trains allow.
    fn link<'c>(&'c self, chaining: &mut Chaining<'c>) {
        let position = chaining.links.len();
        if position == chaining.length {
            let [first, last] = chaining.ends.unwrap();
            // Each chain turns up from both ends; keep one of the two.
            if first.stop < last.stop {
                let ends = [
                    (chaining.order[0], first),
                    (chaining.order[position - 1], last),
                ];
                if let Some(chain) = self.chained(&chaining.links, ends) {
                    chaining.bytes += chain.bytes();
                    chaining.found.push(chain);
                }
                if chaining.found.len() >= chaining.room || chaining.bytes > chaining.budget {
                    // Most chains are covered by better ones, which frees their memory.
                    chaining.found = self.uncovered(std::mem::take(&mut chaining.found));
                    chaining.room = (2 * chaining.found.len()).max(CHAIN_BATCH);
                    chaining.bytes = chaining.found.iter().map(Choice::bytes).sum();
                    chaining.cut |= chaining.bytes > chaining.budget / 2;
                }
            }
            return;
        }
        for slot in 0..chaining.left.len() {
            let (profile, left) = chaining.left[slot];
            // The required trains must chain without the optional one, so it goes at an end.
            let inside = position > 0 && position + 1 < chaining.length;
            if left == 0 || (inside && chaining.anchor == Some(profile)) {
                continue;
            }
            chaining.left[slot].1 -= 1;
            chaining.order.push(profile);
            if position == 0 {
                for run in &self.runs[profile] {
                    let ends = run.ends.unwrap();
                    for first in 0..2 {
                        chaining.ends = Some([ends[first], ends[1 - first]]);
                        chaining.stops = vec![ends[first].stop, ends[1 - first].stop];
                        chaining.links.push(run);
                        self.link(chaining);
                        chaining.links.pop();
                    }
                }
            } else {
                let [first, last] = chaining.ends.unwrap();
                for &(run, which) in &self.ending[profile][last.stop] {
                    let route = &self.runs[profile][run];
                    let next = route.ends.unwrap()[1 - which];
                    chaining.steps += 1;
                    if chaining.steps.is_multiple_of(1024) && milliseconds() >= self.deadline {
                        chaining.late = true;
                        chaining.cut = true;
                    }
                    chaining.cut |= chaining.steps >= CHAIN_STEPS;
                    if chaining.cut {
                        break;
                    }
                    if chaining.stops.contains(&next.stop) {
                        continue;
                    }
                    chaining.stops.push(next.stop);
                    chaining.links.push(route);
                    chaining.ends = Some([first, next]);
                    self.link(chaining);
                    chaining.ends = Some([first, last]);
                    chaining.links.pop();
                    chaining.stops.pop();
                }
            }
            chaining.order.pop();
            chaining.left[slot].1 += 1;
            if chaining.cut {
                return;
            }
        }
    }

    /// A class that scores at least what the chains of `block` do, without building them: for two
    /// trains, one choice for each pair of ends their routes can join between; for more, a single
    /// choice that scores the most any two ends could.
    fn outline(&mut self, block: &Block) -> usize {
        if let [profile] = block.0[..] {
            return profile;
        }
        if let Some(&class) = self.outlines.get(block) {
            return class;
        }
        let mut found: Vec<Choice> = vec![];
        if let [first, second] = block.0[..] {
            let mut seen = HashSet::new();
            for stop in 0..self.network.problem.stops.len() {
                for &(a, near) in &self.sketched[first][stop] {
                    for &(z, far) in &self.sketched[second][stop] {
                        let links = [&self.sketches[first][a], &self.sketches[second][z]];
                        let ends = [
                            (first, links[0].ends.unwrap()[1 - near]),
                            (second, links[1].ends.unwrap()[1 - far]),
                        ];
                        if ends[0].1.stop == ends[1].1.stop {
                            continue;
                        }
                        let choice = self.chained(&links, ends).unwrap();
                        if seen.insert((choice.add, choice.cover.clone())) {
                            found.push(choice);
                        }
                    }
                }
            }
        } else {
            found.push(Choice {
                add: self.chain_bound(block),
                cover: vec![],
                offers: vec![],
                ends: None,
                reach: bits(0),
                root: false,
                parts: vec![],
                resources: bits(0),
                subsidy: 0,
                passes: 0,
                members: vec![],
            });
        }
        let class = self.classes.len();
        self.classes.push(found);
        self.outlines.insert(block.clone(), class);
        class
    }

    /// More than any chain of `block` can score: the best two ends its trains reach, whether or
    /// not routes join them.
    fn chain_bound(&self, block: &Block) -> i32 {
        let mut ends: Vec<(End, i32)> = vec![];
        let mut subsidy = 0;
        for &profile in &block.0 {
            let revenues = &self.train(profile).revenues;
            for run in &self.runs[profile] {
                for end in run.ends.unwrap() {
                    ends.push((end, revenues[end.stop].max(0)));
                }
            }
            subsidy += self.runs[profile]
                .iter()
                .map(|run| run.add + run.cover.iter().map(|&(_, amount)| amount).sum::<i32>())
                .max()
                .unwrap_or(0);
        }
        ends.sort_unstable();
        ends.dedup();
        let mut best = 0;
        for (index, &(a, paid)) in ends.iter().enumerate() {
            for &(z, other) in &ends[index + 1..] {
                if a.stop != z.stop {
                    best = best.max(self.bonus(a, z) + paid + other);
                }
            }
        }
        best + subsidy
    }

    /// Every way to split the fleet's trains into units, as the profiles of each unit's trains.
    ///
    /// A train that is not a freight train is always a unit of its own. Freight trains run alone
    /// or in chains: any of the required ones may run, as one chain, and when optional ones run
    /// beside them exactly one joins that chain; the other optional ones group freely.
    fn patterns(&self) -> Vec<Vec<Block>> {
        let mut plain = vec![];
        let mut required = vec![];
        let mut optional = vec![];
        for (profile, trains) in self.profiles.iter().enumerate() {
            let list = match self.train_policy(profile).freight {
                None => &mut plain,
                Some(Freight::Required) => &mut required,
                Some(Freight::Optional) => &mut optional,
            };
            list.extend(trains.iter().map(|_| profile));
        }
        let mut seen = HashSet::new();
        let mut patterns = vec![];
        for subset in 0..1usize << required.len() {
            let main: Vec<usize> = (0..required.len())
                .filter(|index| subset >> index & 1 == 1)
                .map(|index| required[index])
                .collect();
            let anchors = if main.is_empty() { 0 } else { optional.len() };
            for anchor in std::iter::once(None).chain((0..anchors).map(Some)) {
                let mut fixed: Vec<Block> =
                    plain.iter().map(|&profile| (vec![profile], None)).collect();
                let mut rest = vec![];
                match anchor {
                    None if main.is_empty() => rest = optional.clone(),
                    None => fixed.push((main.clone(), None)),
                    Some(anchor) => {
                        let mut block = main.clone();
                        block.push(optional[anchor]);
                        block.sort_unstable();
                        fixed.push((block, Some(optional[anchor])));
                        rest = optional.clone();
                        rest.remove(anchor);
                    }
                }
                partitions(&rest, &mut vec![], &mut |blocks| {
                    let mut pattern = fixed.clone();
                    pattern.extend(blocks.iter().map(|block| (block.clone(), None)));
                    pattern.sort_unstable();
                    if seen.insert(pattern.clone()) {
                        patterns.push(pattern);
                    }
                });
            }
        }
        // Trains running alone are the cheapest to search and usually the best, so they set the
        // score the chains have to beat.
        patterns.sort_by_key(|pattern| std::cmp::Reverse(pattern.len()));
        patterns
    }

    /// Searches the patterns in turn, while there is time.
    fn run(&mut self) {
        for pattern in self.patterns() {
            if self.exhausted {
                break;
            }
            self.search(&pattern);
        }
    }

    /// Searches one pattern for a fleet that beats the best so far.
    fn search(&mut self, pattern: &[Block]) {
        let bound: i32 = pattern
            .iter()
            .map(|block| match block.0[..] {
                [profile] => self.classes[profile]
                    .iter()
                    .map(Choice::weight)
                    .max()
                    .unwrap_or(0),
                _ => self.chain_bound(block),
            })
            .sum();
        if bound <= self.score.total() {
            return;
        }
        // Chains are costly to build, so first see whether outlines of them could do any better.
        if pattern.iter().any(|block| block.0.len() > 1) {
            let mut outlines = vec![];
            for block in pattern {
                let class = self.outline(block);
                if !self.classes[class].is_empty() {
                    outlines.push(class);
                } else if block.0.len() > 1 {
                    return;
                }
            }
            let mut search = Search::new(self, outlines);
            search.relaxed = true;
            search.tune();
            search.walk(0);
            let (beaten, expansions) = (search.beaten, search.expansions);
            self.expansions += expansions;
            if !beaten {
                self.exhausted |= milliseconds() >= self.deadline;
                return;
            }
        }
        let mut units = vec![];
        for block in pattern {
            let class = self.class(block);
            if !self.classes[class].is_empty() {
                units.push(class);
            } else if block.0.len() > 1 {
                // These trains cannot chain, and the patterns that split them up cover the rest.
                return;
            }
        }
        let mut search = Search::new(self, units);
        search.tune();
        search.walk(0);
        let Search {
            found,
            expansions,
            exhausted,
            ..
        } = search;
        self.expansions += expansions;
        self.exhausted |= exhausted;
        if let Some(found) = found {
            self.score = found.score;
            self.best = found.members;
            self.best_passed = found.passed;
        }
    }
}

/// A chain of freight routes being built from one end.
struct Chaining<'c> {
    /// How many trains of each profile are still to join.
    left: Vec<(usize, usize)>,
    anchor: Option<usize>,
    length: usize,
    links: Vec<&'c Choice>,
    /// The profile of each link.
    order: Vec<usize>,
    /// The stops the chain joins at, with both its ends.
    stops: Vec<usize>,
    ends: Option<[End; 2]>,
    steps: usize,
    /// Whether the chains were more than the search will build, and whether for want of time.
    cut: bool,
    late: bool,
    /// How many chains to find before dropping the covered ones.
    room: usize,
    /// The memory the chains may take, and what those found so far do.
    budget: usize,
    bytes: usize,
    found: Vec<Choice>,
}

const TUNING_ROUNDS: usize = 60;
const CHAIN_STEPS: usize = 4_000_000;
const CHAIN_BATCH: usize = 8192;

/// Visits every way to split `rest` into blocks, beside the `blocks` already made.
fn partitions(rest: &[usize], blocks: &mut Vec<Vec<usize>>, visit: &mut impl FnMut(&[Vec<usize>])) {
    let Some((&first, rest)) = rest.split_first() else {
        visit(blocks);
        return;
    };
    blocks.push(vec![first]);
    partitions(rest, blocks, visit);
    blocks.pop();
    for index in 0..blocks.len() {
        blocks[index].push(first);
        partitions(rest, blocks, visit);
        blocks[index].pop();
    }
}

/// The search of one pattern: a choice for each unit, taken in turn.
///
/// What a fleet scores is each choice's `add` plus the best amount any choice pays for each item,
/// so a choice's gain over the choices already taken only falls as more are taken. Each depth
/// keeps, per class, the choices that could still be part of a better fleet with their gains then,
/// best first; deeper levels look only at those.
struct Search<'s> {
    /// By slot, its class's choices, and its ways where it has them, which are then its options
    /// in place of its choices.
    slot_choices: Vec<&'s [Choice]>,
    slot_ways: Vec<&'s [Way]>,
    connected: bool,
    rooted: bool,
    /// Where the hexes start among the items, and where they end.
    hexes: usize,
    pairs: usize,
    /// Each unit's slot, and each slot's class: units of one class share a slot.
    units: Vec<usize>,
    slots: Vec<usize>,
    /// The last unit of each slot.
    until: Vec<usize>,
    /// What the choices taken pay for each item, and the most any choice could.
    paid: Vec<i32>,
    peak: Vec<i32>,
    /// How much of an item's amount counts toward a choice's gain; `slack` holds the rest of every
    /// item once, so that choices which pay for the same item do not all count it.
    cap: Vec<i32>,
    slack: i32,
    trail: Vec<(usize, i32)>,
    used: Bits,
    /// The blocked passes the choices taken make, and how many the fleet may make.
    passes: u32,
    pass_limit: u32,
    /// Whether one unit's choice can keep another from its own: exclusive track or blocked passes.
    contended: bool,
    value: i32,
    chosen: Vec<Option<usize>>,
    /// By depth and slot, the (gain, choice) pairs still worth taking.
    lists: Vec<Vec<Vec<(i32, u32)>>>,
    tops: Vec<Vec<i32>>,
    /// The choices of each slot already tried by an earlier unit of the slot.
    barred: Vec<Vec<bool>>,
    /// The score to beat.
    total: i32,
    /// The least subsidy a fleet's stops must pay, what the choices taken pay, and the most any
    /// choice of each slot does.
    need: i32,
    subsidy: i32,
    most: Vec<i32>,
    /// Where a floor asks for subsidy, by depth and by the subsidy still wanted, the most the
    /// units from that depth on could add while paying it: each unit's best choice paying each
    /// amount, or none, their track and blocked passes left out. `i32::MIN` where they cannot
    /// pay it; empty where the floor is too high to tabulate.
    paying: Vec<Vec<i32>>,
    /// Where a floor asks for subsidy, by slot, its choices by what they pay, the most first,
    /// each as (worth, choice) the most valuable first: the last unit looks only at those paying
    /// what is still wanted.
    by_subsidy: Vec<Groups>,
    found: Option<Found>,
    deadline: f64,
    expansions: u64,
    exhausted: bool,
    /// Whether the classes are outlines, searched only to learn whether a better fleet could
    /// exist, and whether one could.
    relaxed: bool,
    beaten: bool,
}

/// The most subsidy floor tabulated, past which the search bounds a fleet's subsidy by each
/// unit's most alone.
const PAYING_TABLE_LIMIT: i32 = 4096;

/// A class's options by what they pay the treasury, the most first, each as (worth, option) the
/// most valuable first.
type Groups = Vec<(i32, Vec<(i32, u32)>)>;

/// One option of a slot: a choice, or one of its ways, with what it adds and pays the treasury
/// and the passable stops it passes.
#[derive(Clone, Copy)]
struct Pick<'s> {
    choice: &'s Choice,
    add: i32,
    subsidy: i32,
    passed: u64,
}

impl Pick<'_> {
    fn weight(&self) -> i32 {
        self.add
            + self
                .choice
                .cover
                .iter()
                .chain(&self.choice.offers)
                .map(|&(_, amount)| amount)
                .sum::<i32>()
    }
}

/// The option of a slot with these choices and ways: a choice, or where there are ways, a way.
#[inline]
fn picked<'s>(choices: &'s [Choice], ways: &[Way], option: usize) -> Pick<'s> {
    if ways.is_empty() {
        let choice = &choices[option];
        return Pick {
            choice,
            add: choice.add,
            subsidy: choice.subsidy,
            passed: 0,
        };
    }
    let way = ways[option];
    Pick {
        choice: &choices[way.choice as usize],
        add: way.add,
        subsidy: way.subsidy,
        passed: way.passed,
    }
}

/// A fleet a search found: its score, its routes, and the passable stops each passes.
struct Found {
    score: Score,
    members: Vec<(usize, usize)>,
    passed: Vec<u64>,
}

impl<'s> Search<'s> {
    fn new(fleet: &'s Fleet<'_>, classes: Vec<usize>) -> Self {
        let policy = fleet.policy;
        let problem = fleet.network.problem;
        let hexes = problem.stops.len();
        let top = |class: usize| {
            fleet.classes[class]
                .iter()
                .map(Choice::weight)
                .max()
                .unwrap_or(0)
        };
        // The units that can score most go first, so the bound on the rest is the smaller one.
        let mut order = classes;
        order.sort_by_cached_key(|&class| (std::cmp::Reverse(top(class)), class));
        let mut slots: Vec<usize> = vec![];
        let mut units = vec![];
        for class in order {
            if slots.last() != Some(&class) {
                slots.push(class);
            }
            units.push(slots.len() - 1);
        }
        let until = (0..slots.len())
            .map(|slot| units.iter().rposition(|&unit| unit == slot).unwrap())
            .collect();
        let pairs = hexes + policy.coordinates.len();
        let items = pairs + fleet.pairs.borrow().len();
        let mut peak = vec![0; items];
        for &class in &slots {
            for choice in &fleet.classes[class] {
                for &(item, amount) in &choice.cover {
                    peak[item] = peak[item].max(amount);
                }
            }
        }
        let mut search = Self {
            slot_choices: slots
                .iter()
                .map(|&class| fleet.classes[class].as_slice())
                .collect(),
            slot_ways: slots
                .iter()
                .map(|&class| fleet.ways.get(class).map_or(&[][..], Vec::as_slice))
                .collect(),
            connected: policy.connectivity.is_some(),
            rooted: policy
                .connectivity
                .as_ref()
                .is_some_and(|connectivity| connectivity.root.is_some()),
            hexes,
            pairs,
            until,
            paid: vec![0; items],
            peak,
            cap: vec![i32::MAX; items],
            slack: 0,
            trail: vec![],
            used: bits(if policy.shared_track {
                0
            } else {
                problem.resource_count
            }),
            passes: 0,
            pass_limit: problem.blocked_passes,
            contended: !policy.shared_track
                || slots
                    .iter()
                    .any(|&class| fleet.classes[class].iter().any(|choice| choice.passes > 0)),
            value: 0,
            chosen: vec![None; units.len()],
            lists: vec![vec![vec![]; slots.len()]; units.len()],
            tops: vec![vec![0; slots.len()]; units.len()],
            barred: vec![],
            total: fleet.score.total(),
            need: fleet.minimum.unwrap_or(0),
            subsidy: 0,
            most: vec![],
            paying: vec![],
            by_subsidy: vec![],
            found: None,
            deadline: fleet.deadline,
            expansions: 0,
            exhausted: false,
            relaxed: false,
            beaten: false,
            units,
            slots,
        };
        let slots = 0..search.slots.len();
        search.barred = slots
            .clone()
            .map(|slot| vec![false; search.options(slot)])
            .collect();
        search.most = slots
            .clone()
            .map(|slot| {
                search
                    .picks(slot)
                    .map(|pick| pick.subsidy)
                    .max()
                    .unwrap_or(0)
            })
            .collect();
        if search.need > 0 {
            search.paying = search.paying_table();
            search.by_subsidy = slots.map(|slot| search.by_subsidy(slot)).collect();
        }
        search
    }

    /// How many options the slot has: its class's ways where it has them, else its choices.
    fn options(&self, slot: usize) -> usize {
        match self.slot_ways[slot] {
            [] => self.slot_choices[slot].len(),
            ways => ways.len(),
        }
    }

    #[inline]
    fn pick(&self, slot: usize, option: usize) -> Pick<'s> {
        picked(self.slot_choices[slot], self.slot_ways[slot], option)
    }

    fn picks(&self, slot: usize) -> impl Iterator<Item = Pick<'s>> + '_ {
        (0..self.options(slot)).map(move |option| self.pick(slot, option))
    }

    /// By depth and by the subsidy still wanted up to the floor, the most the units from that
    /// depth on could add while paying it, their track and blocked passes left out: each takes
    /// the best option paying each amount it can, or none. Empty with a floor too high to
    /// tabulate.
    fn paying_table(&self) -> Vec<Vec<i32>> {
        if self.need > PAYING_TABLE_LIMIT {
            return vec![];
        }
        let need = self.need as usize;
        let units = &self.units;
        let mut table = vec![vec![i32::MIN; need + 1]; units.len() + 1];
        table[units.len()][0] = 0;
        for depth in (0..units.len()).rev() {
            // The most an option paying each amount is worth.
            let mut by_subsidy: Vec<(usize, i32)> = vec![];
            for pick in self.picks(units[depth]) {
                let paid = pick.subsidy.max(0) as usize;
                match by_subsidy.iter_mut().find(|(amount, _)| *amount == paid) {
                    Some((_, worth)) => *worth = (*worth).max(pick.weight()),
                    None => by_subsidy.push((paid, pick.weight())),
                }
            }
            for wanted in 0..=need {
                let mut most = table[depth + 1][wanted];
                for &(paid, worth) in &by_subsidy {
                    let rest = table[depth + 1][wanted.saturating_sub(paid)];
                    if rest != i32::MIN {
                        most = most.max(worth.saturating_add(rest));
                    }
                }
                table[depth][wanted] = most;
            }
        }
        table
    }

    fn by_subsidy(&self, slot: usize) -> Groups {
        let mut groups: Groups = vec![];
        for (option, pick) in self.picks(slot).enumerate() {
            let entry = (pick.weight(), option as u32);
            match groups.iter_mut().find(|(paid, _)| *paid == pick.subsidy) {
                Some((_, options)) => options.push(entry),
                None => groups.push((pick.subsidy, vec![entry])),
            }
        }
        groups.sort_unstable_by_key(|&(paid, _)| std::cmp::Reverse(paid));
        for (_, options) in &mut groups {
            options.sort_unstable_by(|a, b| b.cmp(a));
        }
        groups
    }

    /// The most the units from `depth` on could add once the choices taken pay `subsidy`:
    /// `i32::MIN` where they cannot make up the floor, and `i32::MAX` where it is not tabulated.
    fn paying(&self, depth: usize, subsidy: i32) -> i32 {
        if self.paying.is_empty() {
            return i32::MAX;
        }
        self.paying[depth][(self.need - subsidy).max(0) as usize]
    }

    /// Whether the units from `depth` on could pay what the floor still asks and lift the fleet
    /// above the score to beat, its value being `value` once the choices taken pay `subsidy`.
    fn could_pay(&self, depth: usize, value: i32, subsidy: i32) -> bool {
        match self.paying(depth, subsidy) {
            i32::MIN => false,
            i32::MAX => true,
            rest => {
                i64::from(value) + i64::from(self.slack) + i64::from(rest) > i64::from(self.total)
            }
        }
    }

    /// At most what `pick` adds to the choices taken, short of the amounts `slack` holds.
    #[inline]
    fn gain(&self, pick: Pick<'_>) -> i32 {
        self.gain_of(pick.choice, pick.add)
    }

    /// At most what the choice adds to those taken when it adds `add` beside its cover.
    #[inline]
    fn gain_of(&self, choice: &Choice, add: i32) -> i32 {
        let mut gain = add;
        for &(item, amount) in &choice.cover {
            let more = amount - self.paid[item];
            if more > 0 {
                gain += more.min(self.cap[item]);
            }
        }
        gain
    }

    /// What is left of an item for `slack` once it pays `paid`.
    fn spare(&self, item: usize, paid: i32) -> i32 {
        (self.peak[item] - paid)
            .saturating_sub(self.cap[item])
            .max(0)
    }

    /// Whether the choice may join those taken: its track is free and its blocked passes fit.
    fn fits(&self, choice: &Choice) -> bool {
        !meet(&self.used, &choice.resources) && self.passes + choice.passes <= self.pass_limit
    }

    fn take(&mut self, pick: Pick<'_>) {
        let choice = pick.choice;
        self.value += pick.add;
        self.subsidy += pick.subsidy;
        self.passes += choice.passes;
        for &(item, amount) in &choice.cover {
            let paid = self.paid[item];
            if amount > paid {
                self.trail.push((item, paid));
                self.slack += self.spare(item, amount) - self.spare(item, paid);
                self.value += amount - paid;
                self.paid[item] = amount;
            }
        }
        join(&mut self.used, &choice.resources);
    }

    fn release(&mut self, pick: Pick<'_>, mark: usize, value: i32, slack: i32) {
        let choice = pick.choice;
        for (item, paid) in self.trail.drain(mark..).rev() {
            self.paid[item] = paid;
        }
        for (used, resources) in self.used.iter_mut().zip(&choice.resources) {
            *used &= !resources;
        }
        self.passes -= choice.passes;
        self.subsidy -= pick.subsidy;
        self.value = value;
        self.slack = slack;
    }

    /// Lists, for `depth`, the choices of each slot that could still be part of a better fleet;
    /// false when none of them can be.
    fn refresh(&mut self, depth: usize) -> bool {
        for slot in 0..self.slots.len() {
            if self.until[slot] < depth {
                continue;
            }
            let mut list = std::mem::take(&mut self.lists[depth][slot]);
            list.clear();
            // Apart for a slot with ways and one without: a branch inside the loop made 1860's
            // heaviest searches a third slower.
            let (choices, ways) = (self.slot_choices[slot], self.slot_ways[slot]);
            let gain = |option: usize| match ways {
                [] => self.gain_of(&choices[option], choices[option].add),
                _ => {
                    let way = ways[option];
                    self.gain_of(&choices[way.choice as usize], way.add)
                }
            };
            match (depth, ways) {
                (0, []) => list.extend(
                    choices
                        .iter()
                        .enumerate()
                        .map(|(option, choice)| (self.gain_of(choice, choice.add), option as u32)),
                ),
                (0, _) => list.extend((0..ways.len()).map(|option| (gain(option), option as u32))),
                (_, []) => list.extend(self.lists[depth - 1][slot].iter().map(|&(_, option)| {
                    let choice = &choices[option as usize];
                    (self.gain_of(choice, choice.add), option)
                })),
                _ => list.extend(
                    self.lists[depth - 1][slot]
                        .iter()
                        .map(|&(_, option)| (gain(option as usize), option)),
                ),
            }
            self.tops[depth][slot] = list.iter().map(|&(gain, _)| gain).max().unwrap_or(0);
            self.lists[depth][slot] = list;
        }
        let rest: i32 = self.units[depth..]
            .iter()
            .map(|&slot| self.tops[depth][slot])
            .sum();
        let room = self.total - self.value - self.slack;
        if rest <= room {
            return false;
        }
        for slot in 0..self.slots.len() {
            if self.until[slot] >= depth {
                let others = rest - self.tops[depth][slot];
                let list = &mut self.lists[depth][slot];
                list.retain(|&(gain, _)| gain + others > room);
                list.sort_unstable_by(|a, b| b.cmp(a));
            }
        }
        true
    }

    /// Sets how much of each item a choice's gain may count, so that the bound on a whole fleet is
    /// as low as it can be made.
    ///
    /// With every item counted in full by every unit, units that would pay for the same stops all
    /// count them, and the bound is far above any fleet. Capping an item at λ and holding the rest
    /// of it once in `slack` is still a bound for any λ: it is the Lagrangian relaxation of the
    /// cover, and subgradient steps on λ bring it down to near the best fleet.
    fn tune(&mut self) {
        // A fleet to aim at: each unit in turn takes what gains most.
        for unit in 0..self.units.len() {
            let slot = self.units[unit];
            let best = (0..self.options(slot))
                .filter(|&option| self.fits(self.pick(slot, option).choice))
                .max_by_key(|&option| self.gain(self.pick(slot, option)));
            if let Some(option) = best {
                self.take(self.pick(slot, option));
                self.chosen[unit] = Some(option);
            }
        }
        let aim = self.value;
        self.offer();
        self.paid.fill(0);
        self.used.fill(0);
        self.passes = 0;
        self.subsidy = 0;
        self.trail.clear();
        self.chosen.fill(None);
        self.value = 0;
        if self.units.len() < 3 {
            return;
        }
        let aim = f64::from(aim.max(self.total));
        let weights: Vec<i32> = (0..self.slots.len())
            .map(|slot| self.units.iter().filter(|&&unit| unit == slot).count() as i32)
            .collect();
        let mut caps: Vec<f64> = self.peak.iter().map(|&peak| f64::from(peak)).collect();
        let mut best = (i32::MAX, self.cap.clone());
        let mut scale = 1.0;
        let mut stalled = 0;
        for _ in 0..TUNING_ROUNDS {
            for (cap, &tuned) in self.cap.iter_mut().zip(&caps) {
                *cap = tuned as i32;
            }
            // The bound under these caps, and which way each cap would lower it.
            let mut bound: i32 = (0..caps.len()).map(|item| self.spare(item, 0)).sum();
            let mut slope = vec![-1; caps.len()];
            for (slot, &weight) in weights.iter().enumerate() {
                let Some(top) = self.picks(slot).max_by_key(|&pick| self.gain(pick)) else {
                    continue;
                };
                bound += weight * self.gain(top);
                for &(item, amount) in &top.choice.cover {
                    if self.cap[item] <= amount {
                        slope[item] += weight;
                    }
                }
            }
            if bound < best.0 {
                best = (bound, self.cap.clone());
                stalled = 0;
            } else {
                stalled += 1;
                if stalled == 4 {
                    scale /= 2.0;
                    stalled = 0;
                }
            }
            // A cap stays between nothing and the whole item.
            for (item, slope) in slope.iter_mut().enumerate() {
                if (*slope < 0 && self.cap[item] >= self.peak[item])
                    || (*slope > 0 && self.cap[item] <= 0)
                {
                    *slope = 0;
                }
            }
            let norm: i32 = slope.iter().map(|slope| slope * slope).sum();
            if norm == 0 || f64::from(bound) <= aim {
                break;
            }
            let step = scale * (f64::from(bound) - aim) / f64::from(norm);
            for (item, cap) in caps.iter_mut().enumerate() {
                *cap =
                    (*cap - step * f64::from(slope[item])).clamp(0.0, f64::from(self.peak[item]));
            }
        }
        self.cap = best.1;
        self.slack = (0..caps.len()).map(|item| self.spare(item, 0)).sum();
    }

    fn walk(&mut self, depth: usize) {
        self.expansions += 1;
        if self.expansions.is_multiple_of(16) && milliseconds() >= self.deadline {
            self.exhausted = true;
        }
        if self.exhausted {
            return;
        }
        let count = self.units.len();
        if depth == count {
            self.offer();
            return;
        }
        // The last unit takes its choices from the list above it: those gains are from before the
        // unit above chose, so they only overstate, and most are never looked at.
        let last = depth + 1 == count;
        // Under a subsidy floor the last unit looks only at the choices paying what is wanted.
        let grouped = last && !self.by_subsidy.is_empty();
        let from = if grouped {
            depth
        } else if last && depth > 0 {
            depth - 1
        } else if self.refresh(depth) {
            depth
        } else {
            return;
        };
        let slot = self.units[depth];
        let after: i32 = self.units[depth + 1..]
            .iter()
            .map(|&slot| self.tops[depth][slot])
            .sum();
        // The most subsidy the units after this one could add, where a floor asks for some.
        let subsidy_after: i32 = if self.need > 0 {
            self.units[depth + 1..]
                .iter()
                .map(|&slot| self.most[slot])
                .sum()
        } else {
            0
        };
        if self.subsidy + self.most[slot] + subsidy_after < self.need
            || !self.could_pay(depth, self.value, self.subsidy)
        {
            return;
        }
        let mut tried = vec![];
        let mut explored = false;
        // Loaded before the loop, which changes the search and would have them loaded again for
        // each option.
        let (choices, ways) = (self.slot_choices[slot], self.slot_ways[slot]);
        if grouped {
            explored = self.walk_paying(depth, slot);
        }
        for index in 0..if grouped {
            0
        } else {
            self.lists[from][slot].len()
        } {
            let (gain, option) = self.lists[from][slot][index];
            if self.value + self.slack + gain + after <= self.total {
                break;
            }
            let option = option as usize;
            let pick = picked(choices, ways, option);
            if self.barred[slot][option]
                || !self.fits(pick.choice)
                || self.subsidy + pick.subsidy + subsidy_after < self.need
                || !self.could_pay(depth + 1, self.value + gain, self.subsidy + pick.subsidy)
            {
                continue;
            }
            let (mark, value, slack) = (self.trail.len(), self.value, self.slack);
            self.take(pick);
            if !last || self.value > self.total {
                self.chosen[depth] = Some(option);
                self.walk(depth + 1);
                self.chosen[depth] = None;
                explored = true;
            }
            self.release(pick, mark, value, slack);
            // A later unit of the same class taking this choice would only swap the two.
            if self.until[slot] > depth {
                self.barred[slot][option] = true;
                tried.push(option);
            }
            if self.exhausted {
                break;
            }
        }
        // Leaving a train out can only help where trains get in each other's way, or where no
        // choice of this unit is worth taking; a fleet that does not hold together is cut down
        // when it is offered.
        if (!explored || self.contended)
            && !self.exhausted
            && self.value + self.slack + after > self.total
            && self.subsidy + subsidy_after >= self.need
            && self.could_pay(depth + 1, self.value, self.subsidy)
        {
            self.walk(depth + 1);
        }
        for option in tried {
            self.barred[slot][option] = false;
        }
    }

    /// Takes, as the last unit, each choice of the slot that pays what the floor still wants
    /// and could lift the fleet above the score to beat; whether any was taken.
    fn walk_paying(&mut self, depth: usize, slot: usize) -> bool {
        let groups = std::mem::take(&mut self.by_subsidy[slot]);
        let (choices, ways) = (self.slot_choices[slot], self.slot_ways[slot]);
        let wanted = self.need - self.subsidy;
        let mut explored = false;
        'groups: for (paid, options) in &groups {
            if *paid < wanted {
                break;
            }
            for &(worth, option) in options {
                // A choice's worth is at least what it adds, and the rest are worth less.
                if self.value + self.slack + worth <= self.total {
                    break;
                }
                let option = option as usize;
                let pick = picked(choices, ways, option);
                if self.barred[slot][option] || !self.fits(pick.choice) {
                    continue;
                }
                let (mark, value, slack) = (self.trail.len(), self.value, self.slack);
                self.take(pick);
                if self.value > self.total {
                    self.chosen[depth] = Some(option);
                    self.walk(depth + 1);
                    self.chosen[depth] = None;
                    explored = true;
                }
                self.release(pick, mark, value, slack);
                if self.exhausted {
                    break 'groups;
                }
            }
        }
        self.by_subsidy[slot] = groups;
        explored
    }

    /// Scores the choices taken as a fleet, or the parts of them that hold together as one.
    fn offer(&mut self) {
        if self.value <= self.total {
            return;
        }
        if self.relaxed {
            self.beaten = true;
            self.exhausted = true;
            return;
        }
        let picked: Vec<Pick<'_>> = (0..self.units.len())
            .filter_map(|unit| Some(self.pick(self.units[unit], self.chosen[unit]?)))
            .collect();
        if !self.connected {
            self.keep(&picked);
            return;
        }
        // Each route is a node, and routes that share a connectivity stop are joined.
        let mut nodes: Vec<(&[u64], bool, usize)> = vec![];
        for (index, pick) in picked.iter().enumerate() {
            let choice = pick.choice;
            if choice.parts.is_empty() {
                nodes.push((&choice.reach, choice.root, index));
            }
            for (reach, root) in &choice.parts {
                nodes.push((reach, *root, index));
            }
        }
        let mut group = vec![usize::MAX; nodes.len()];
        let mut groups = 0;
        for start in 0..nodes.len() {
            if group[start] != usize::MAX {
                continue;
            }
            group[start] = groups;
            let mut pending = vec![start];
            while let Some(node) = pending.pop() {
                for other in 0..nodes.len() {
                    if group[other] == usize::MAX && meet(nodes[node].0, nodes[other].0) {
                        group[other] = groups;
                        pending.push(other);
                    }
                }
            }
            groups += 1;
        }
        for component in 0..groups {
            let inside = |index: usize| {
                nodes
                    .iter()
                    .zip(&group)
                    .filter(|(node, _)| node.2 == index)
                    .all(|(_, &group)| group == component)
            };
            let rooted = nodes
                .iter()
                .zip(&group)
                .any(|(node, &group)| group == component && node.1);
            if self.rooted && !rooted {
                continue;
            }
            // A chain only partly inside is dropped whole: the pattern that splits it keeps the
            // routes that are inside.
            let kept: Vec<Pick<'_>> = (0..picked.len())
                .filter(|&index| inside(index))
                .map(|index| picked[index])
                .collect();
            self.keep(&kept);
        }
    }

    /// Records `kept` as the best fleet if it scores more than the best so far.
    fn keep(&mut self, kept: &[Pick<'_>]) {
        let mut paid = vec![0; self.paid.len()];
        let mut total = 0;
        let mut stop_subsidy = 0;
        for pick in kept {
            total += pick.add;
            stop_subsidy += pick.subsidy;
            for &(item, amount) in &pick.choice.cover {
                if amount > paid[item] {
                    total += amount - paid[item];
                    paid[item] = amount;
                }
            }
        }
        if stop_subsidy < self.need {
            return;
        }
        if total > self.total {
            let subsidy = paid[self.hexes..self.pairs].iter().sum::<i32>() + stop_subsidy;
            self.total = total;
            self.found = Some(Found {
                score: Score {
                    revenue: total - subsidy,
                    subsidy,
                },
                members: kept
                    .iter()
                    .flat_map(|pick| pick.choice.members.iter().copied())
                    .collect(),
                passed: kept
                    .iter()
                    .flat_map(|pick| pick.choice.members.iter().map(|_| pick.passed))
                    .collect(),
            });
        }
    }
}

/// How many of each train's most valuable routes a subadditive fleet is first searched among, and
/// how many times as many when a better fleet could need more. All it could need are taken at
/// once when they are no more than so many times those searched: the search then ends there.
const FIRST_LEADING: usize = 4;
const LEADING_GROWTH: usize = 4;
const LEADING_REACH: usize = 16;

/// A fleet's best run: what it earns, its routes, whether the search for it finished, whether
/// memory cut it or the listings short of what a better fleet could run, the search's expansions
/// and each train's count of choices.
pub(super) struct Run {
    pub(super) revenue: i32,
    pub(super) subsidy: i32,
    pub(super) routes: Vec<Route>,
    pub(super) finished: bool,
    pub(super) limited: bool,
    pub(super) expansions: u64,
    pub(super) counts: Vec<usize>,
}

/// The best fleet of the trains' candidates, each train's listed the most valuable first.
/// `kept_above` is, by train, what its listing kept only the routes worth more than, if memory
/// made it drop any: whether a better fleet could need those decides whether the answer stands.
pub(super) fn solve(
    network: Network<'_>,
    candidates: &[Rc<Candidates>],
    kept_above: &[Option<i32>],
    deadline: f64,
    memory_budget: usize,
) -> Run {
    Selector::new(
        network,
        candidates,
        kept_above,
        false,
        deadline,
        memory_budget,
    )
    .best(None)
}

/// Every subsidy level of an additive fleet: the run earning most revenue, then each earning
/// most revenue with more subsidy than the last, the ε-constraint method on revenue and subsidy.
/// The listings are made once and each level is a selection among them, from choices kept from
/// one level to the next. Ends where no run has more subsidy, or once a level's search does not
/// finish; the second is then reported as unfinished.
pub(super) fn levels(
    network: Network<'_>,
    candidates: &[Rc<Candidates>],
    kept_above: &[Option<i32>],
    deadline: f64,
    memory_budget: usize,
) -> (Vec<Run>, bool) {
    let mut selector = Selector::new(
        network,
        candidates,
        kept_above,
        true,
        deadline,
        memory_budget,
    );
    let mut runs: Vec<Run> = vec![];
    let mut need = 0;
    loop {
        // No fleet pays more than its trains' best-paying routes together.
        if need > 0 && selector.subsidies.iter().sum::<i32>() < need {
            return (runs, true);
        }
        let run = selector.best(Some(need));
        let settled = run.finished && !run.limited;
        if need > 0 && run.routes.is_empty() {
            return (runs, settled);
        }
        assert!(
            run.subsidy >= need,
            "a level's run pays the subsidy asked for"
        );
        need = run.subsidy + 1;
        runs.push(run);
        if !settled {
            return (runs, false);
        }
    }
}

/// The selection of a fleet among the trains' candidates. A subadditive fleet's is first made
/// among each train's most valuable routes, and among more of them only as a better fleet could
/// need them; asked for subsidy levels, among those too that pay enough, and the choices made are
/// kept for the next level while it needs no more routes.
struct Selector<'a, 'c> {
    network: Network<'a>,
    candidates: &'c [Rc<Candidates>],
    kept_above: &'c [Option<i32>],
    deadline: f64,
    memory_budget: usize,
    subadditive: bool,
    /// By train, how many of its routes the selection is made among, where the fleet is
    /// subadditive.
    leading: Vec<usize>,
    /// By train, at least the most subsidy any of its routes pays, where levels are asked for.
    subsidies: Vec<i32>,
    fleet: Option<Fleet<'a>>,
    expansions: u64,
}

impl<'a, 'c> Selector<'a, 'c> {
    fn new(
        network: Network<'a>,
        candidates: &'c [Rc<Candidates>],
        kept_above: &'c [Option<i32>],
        levels: bool,
        deadline: f64,
        memory_budget: usize,
    ) -> Self {
        let subadditive = subadditive(network.problem);
        debug_assert!(candidates.iter().all(|list| {
            !subadditive || list.is_sorted_by(|better, lesser| better.revenue >= lesser.revenue)
        }));
        let leading = if subadditive {
            candidates
                .iter()
                .map(|list| list.len().min(FIRST_LEADING))
                .collect()
        } else {
            vec![]
        };
        let subsidies = if levels {
            (0..candidates.len())
                .map(|train| most_subsidy(network, train, &candidates[train]))
                .collect()
        } else {
            vec![]
        };
        Self {
            network,
            candidates,
            kept_above,
            deadline,
            memory_budget,
            subadditive,
            leading,
            subsidies,
            fleet: None,
            expansions: 0,
        }
    }

    /// What the train's best route is worth, or nothing when it has none.
    fn best_route(&self, train: usize) -> i64 {
        self.candidates[train]
            .first()
            .map_or(0, |best| i64::from(best.revenue.max(0)))
    }

    /// A subadditive fleet better than `score` needs of the train a route worth more than that
    /// fleet less the other trains' best routes.
    fn floor(&self, train: usize, score: i32) -> i64 {
        let most: i64 = (0..self.candidates.len())
            .map(|train| self.best_route(train))
            .sum();
        i64::from(score) - (most - self.best_route(train))
    }

    /// By train, the least subsidy a route of a fleet paying `need` pays: `need` less what the
    /// other trains' routes could pay at most.
    fn subsidy_floors(&self, need: i32) -> Vec<i32> {
        let most: i32 = self.subsidies.iter().sum();
        self.subsidies
            .iter()
            .map(|&own| need - (most - own))
            .collect()
    }

    /// The best fleet, or the best paying at least `minimum` in subsidy.
    fn best(&mut self, minimum: Option<i32>) -> Run {
        let network = self.network;
        let floors = minimum.map_or(vec![], |need| self.subsidy_floors(need));
        let fleet = loop {
            let mut fleet = match self.fleet.take() {
                Some(mut fleet) => {
                    fleet.restart(minimum);
                    fleet
                }
                None => Fleet::new(
                    network,
                    self.candidates,
                    Runnable::Leading(&self.leading),
                    minimum,
                    &floors,
                    self.deadline,
                    self.memory_budget,
                ),
            };
            fleet.run();
            self.expansions += fleet.expansions;
            fleet.expansions = 0;
            let score = fleet.score.total();
            let needed: Vec<usize> = (0..self.leading.len())
                .map(|train| {
                    let floor = self.floor(train, score);
                    self.candidates[train]
                        .partition_point(|candidate| i64::from(candidate.revenue) > floor)
                })
                .collect();
            let searched = needed
                .iter()
                .zip(&self.leading)
                .all(|(needed, leading)| needed <= leading);
            if fleet.exhausted || fleet.limited || searched {
                break fleet;
            }
            let within_reach =
                needed.iter().sum::<usize>() <= LEADING_REACH * self.leading.iter().sum::<usize>();
            for (leading, needed) in self.leading.iter_mut().zip(needed) {
                *leading = if within_reach {
                    needed.max(*leading)
                } else {
                    *leading * LEADING_GROWTH
                };
            }
        };
        // A listing that kept only its better routes dropped none a better fleet could run when
        // those begin above what it kept.
        let score = fleet.score.total();
        let mut limited = fleet.limited;
        if self.subadditive {
            limited |= (0..self.candidates.len()).any(|train| {
                self.kept_above[train]
                    .is_some_and(|kept| self.floor(train, score) < i64::from(kept))
            });
        } else {
            limited |= self.kept_above.iter().any(Option::is_some);
        }
        // A search cut short scored its routes the way it came to them, and the same routes can be
        // worth more paid at other stops or chained another way. They are few, so a search of those
        // alone runs to its end, and the fleet is then worth what the game will pay for it.
        let (mut score, mut best, mut best_passed) =
            (fleet.score, fleet.best.clone(), fleet.best_passed.clone());
        if (fleet.exhausted || limited) && !best.is_empty() {
            let mut settled = Fleet::new(
                network,
                self.candidates,
                Runnable::Only(&best),
                minimum,
                &[],
                f64::INFINITY,
                self.memory_budget,
            );
            settled.run();
            self.expansions += settled.expansions;
            if settled.score.total() > score.total() {
                (score, best, best_passed) = (settled.score, settled.best, settled.best_passed);
            }
        }
        let mut assigned = vec![0; fleet.profiles.len()];
        let mut routes = vec![];
        let mut members: Vec<_> = best.into_iter().zip(best_passed).collect();
        members.sort_unstable();
        for ((profile, source), passed) in members {
            let trains = &fleet.profiles[profile];
            let train = trains[assigned[profile]];
            assigned[profile] += 1;
            let list = &self.candidates[trains[0]];
            routes.push(Route {
                passed: passed_stops(network, list, source, train, passed),
                ..list.route(source, train, network)
            });
        }
        routes.sort_unstable_by_key(|route| route.train);
        let mut counts = vec![0; self.candidates.len()];
        for (profile, trains) in fleet.profiles.iter().enumerate() {
            for &train in trains {
                counts[train] = fleet.classes[profile].len();
            }
        }
        let run = Run {
            revenue: score.revenue,
            subsidy: score.subsidy,
            routes,
            finished: !fleet.exhausted,
            limited,
            expansions: std::mem::take(&mut self.expansions),
            counts,
        };
        // The next level asks the same of more routes or of the same ones, and takes these
        // choices up again unless more routes are needed.
        if minimum.is_some() && !fleet.exhausted {
            self.fleet = Some(fleet);
        }
        run
    }
}

/// The passable stops of the train's candidate that a way passes, by the bits it names them by:
/// the candidate's stops in the order `Fleet::routes` takes them.
fn passed_stops(
    network: Network<'_>,
    list: &Candidates,
    source: usize,
    train: usize,
    passed: u64,
) -> Vec<usize> {
    if passed == 0 {
        return vec![];
    }
    let candidate = &list[source];
    let connections = || {
        list.connection_ids(candidate)
            .map(|id| &network.connections[id])
    };
    let stops: Vec<usize> = connections()
        .take(1)
        .map(|edge| edge.from)
        .chain(connections().map(|edge| edge.to))
        .collect();
    network.problem.trains[train]
        .passable(&stops)
        .into_iter()
        .enumerate()
        .filter(|&(bit, _)| passed >> bit & 1 == 1)
        .map(|(_, stop)| stop)
        .collect()
}

/// At least the most subsidy any of the train's candidates pays: what the stops it must call at
/// pay, and the best-paying of its passable stops for which its distance leaves room.
fn most_subsidy(network: Network<'_>, train: usize, source: &Candidates) -> i32 {
    let problem = network.problem;
    let train = &problem.trains[train];
    let mut stops: Vec<usize> = vec![];
    let mut passable: Vec<i32> = vec![];
    let mut most = 0;
    for candidate in source.iter() {
        let connections = || {
            source
                .connection_ids(candidate)
                .map(|id| &network.connections[id])
        };
        stops.clear();
        stops.extend(connections().take(1).map(|edge| edge.from));
        stops.extend(connections().map(|edge| edge.to));
        let last = stops.len() - 1;
        let mut cost: u32 = connections().map(|edge| train.crossing_cost(edge)).sum();
        let mut subsidy = 0;
        passable.clear();
        for (index, &stop) in stops.iter().enumerate() {
            if index == 0 || index == last || !train.optional(stop) {
                cost += train.visit_costs[stop];
                subsidy += train.subsidy(stop);
            } else if train.subsidy(stop) > 0 {
                passable.push(train.subsidy(stop));
            }
        }
        passable.sort_unstable_by(|a, b| b.cmp(a));
        let room = train.distance.saturating_sub(cost) as usize;
        subsidy += passable.iter().take(room).sum::<i32>();
        most = most.max(subsidy);
    }
    most
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A train that pays at the stops named, at so many of them where a limit is given.
    fn train(stops: usize, pays: &[(usize, i32)], limit: Option<usize>) -> serde_json::Value {
        let mut revenues = vec![0; stops];
        for &(stop, amount) in pays {
            revenues[stop] = amount;
        }
        serde_json::json!({
            "id": "", "distance": 2, "crossing_costs": [0, 0, 0], "requires_city": false,
            "visit_costs": vec![1; stops], "revenues": revenues,
            "first_bonus": vec![0; stops],
            "fleet": {
                "paying": vec![true; stops], "limited": vec![true; stops],
                "paying_limit": limit, "hex_subsidy": 0, "freight": null,
            },
        })
    }

    /// So many lines of track apart from each other, line `l` between stops `2l` and `2l + 1`.
    fn lines(count: usize, trains: Vec<serde_json::Value>, pay_once: bool) -> Problem {
        let stops = 2 * count;
        serde_json::from_value(serde_json::json!({
            "version": 13, "junction_count": 0, "group_count": 0, "resource_count": count,
            "hex_bonuses": vec![0; count], "budget_ms": 1, "memory_budget_bytes": 1,
            "stops": (0..stops).map(|stop| serde_json::json!({
                "token": true, "blocked": false, "endpoint": true, "allowed": true,
                "city": true, "town": false, "hex": stop / 2, "groups": [],
            })).collect::<Vec<_>>(),
            "arcs": (0..count).map(|line| serde_json::json!({
                "from": 2 * line, "to": 2 * line + 1, "next": [], "junctions": [],
                "resources": [line], "path": line, "hex": line, "crossings": 0,
                "terminal": false,
            })).collect::<Vec<_>>(),
            "trains": trains,
            "fleet": {
                "shared_track": pay_once, "pay_once": pay_once,
                "payment_groups": (0..stops).collect::<Vec<_>>(),
                "connectivity": null, "minimum_cities": 0,
                "coordinates": (0..count).map(|q| serde_json::json!({"q": q, "r": 0}))
                    .collect::<Vec<_>>(),
                "bonus_per_hex": 0, "end_rates": vec![0; stops], "offboard_distance": false,
            },
        }))
        .unwrap()
    }

    fn connections(count: usize) -> Vec<Connection> {
        (0..count)
            .map(|line| Connection {
                from: 2 * line,
                to: 2 * line + 1,
                paths: vec![line],
                resources: vec![line],
                hexes: vec![],
                first_terminal: false,
                last_terminal: false,
                departs_terminal: false,
                crossings: 0,
                counted_crossings: 0,
                gauge: crate::Stretch::Standard,
            })
            .collect()
    }

    /// A train's routes, each along one line and worth so much to its listing.
    fn listed(network: Network<'_>, routes: &[(usize, i32)]) -> Rc<Candidates> {
        let mut list = Candidates::new(network);
        for &(line, revenue) in routes {
            list.push(CandidateView {
                revenue,
                visits: 2,
                connections: &[line],
                resources: &[],
                reversed: false,
                extension: &[],
            });
        }
        Rc::new(list)
    }

    #[test]
    fn a_search_cut_short_settles_the_routes_it_returns() {
        // Two trains run the same route and count one of its stops each. Fourteen trains worth
        // more are searched first, so time runs out before the search comes back to the pair.
        let lone = 14;
        let stops = 2 * (lone + 1);
        let mut trains = vec![
            train(stops, &[(0, 50), (1, 40)], Some(1)),
            train(stops, &[(0, 50), (1, 10)], Some(1)),
        ];
        trains.extend(
            (1..=lone).map(|line| train(stops, &[(2 * line, 100), (2 * line + 1, 100)], None)),
        );
        let problem = lines(lone + 1, trains, true);
        let connections = connections(lone + 1);
        let taken = std::cell::Cell::new(0);
        let network = Network {
            problem: &problem,
            connections: &connections,
            stays: &[],
            adjacency: &[],
            departures: &[],
            quotas: &[],
            taken: &taken,
        };
        let candidates: Vec<_> = (0..lone + 2)
            .map(|train| listed(network, &[(train.saturating_sub(1), 0)]))
            .collect();
        let run = solve(
            network,
            &candidates,
            &vec![None; lone + 2],
            -1.0,
            usize::MAX,
        );
        assert!(!run.finished);
        assert_eq!(run.routes.len(), lone + 2);
        assert_eq!((run.revenue, run.subsidy), (lone as i32 * 200 + 90, 0));
    }

    #[test]
    fn a_listing_cut_for_memory_proves_a_fleet_no_dropped_route_could_better() {
        // Both trains earn most on line 0, which only one can run: 100 + 50 or 60 + 90. A
        // better fleet would need of the first train a route worth more than 150 - 90, and of
        // the second one worth more than 150 - 100.
        let trains = vec![
            train(6, &[(0, 60), (1, 40), (2, 30), (3, 30)], None),
            train(6, &[(0, 50), (1, 40), (4, 25), (5, 25)], None),
        ];
        let problem = lines(3, trains, false);
        let connections = connections(3);
        let taken = std::cell::Cell::new(0);
        let network = Network {
            problem: &problem,
            connections: &connections,
            stays: &[],
            adjacency: &[],
            departures: &[],
            quotas: &[],
            taken: &taken,
        };
        let candidates = [
            listed(network, &[(0, 100), (1, 60)]),
            listed(network, &[(0, 90), (2, 50)]),
        ];
        for (listed_above, cut) in [
            ([None, None], false),
            ([Some(60), Some(50)], false),
            ([Some(61), None], true),
            ([None, Some(51)], true),
        ] {
            let run = solve(
                network,
                &candidates,
                &listed_above,
                f64::INFINITY,
                usize::MAX,
            );
            assert_eq!(
                (run.revenue, run.routes.len(), run.finished),
                (150, 2, true)
            );
            assert_eq!(run.limited, cut, "{listed_above:?}");
        }
    }

    #[test]
    fn a_train_paid_whatever_others_count_runs_beside_them_on_the_best_route() {
        // Line 0 pays 100 and line 1 pays 60; both trains may run on one line, which pays once
        // unless the second train repeats what the first counts.
        let pays = [(0, 60), (1, 40), (2, 30), (3, 30)];
        for (repeats, revenue, lines_run) in [(false, 160, [0, 1]), (true, 200, [0, 0])] {
            let mut repeating = train(4, &pays, None);
            repeating["fleet"]["repeats"] = serde_json::json!(vec![repeats; 4]);
            let problem = lines(2, vec![train(4, &pays, None), repeating], true);
            assert!(validate(&problem).is_ok());
            let connections = connections(2);
            let taken = std::cell::Cell::new(0);
            let network = Network {
                problem: &problem,
                connections: &connections,
                stays: &[],
                adjacency: &[],
                departures: &[],
                quotas: &[],
                taken: &taken,
            };
            let routes = [(0, 100), (1, 60)];
            let candidates = [listed(network, &routes), listed(network, &routes)];
            let run = solve(
                network,
                &candidates,
                &[None, None],
                f64::INFINITY,
                usize::MAX,
            );
            assert_eq!(
                (run.revenue, run.finished, run.limited),
                (revenue, true, false)
            );
            let mut ran: Vec<usize> = run
                .routes
                .iter()
                .map(|route| route.connections[0].paths[0])
                .collect();
            ran.sort_unstable();
            assert_eq!(ran, lines_run);
        }
    }

    #[test]
    fn trains_counting_stops_once_run_routes_beyond_their_best_leading_ones() {
        // The twenty best routes of each train all run on line 0, whose stops pay once: the best
        // fleet pairs one of them with the least of the other train's, on line 1.
        let pays = [(0, 60), (1, 40), (2, 20), (3, 10)];
        let problem = lines(2, vec![train(4, &pays, None), train(4, &pays, None)], true);
        let connections = connections(2);
        let taken = std::cell::Cell::new(0);
        let network = Network {
            problem: &problem,
            connections: &connections,
            stays: &[],
            adjacency: &[],
            departures: &[],
            quotas: &[],
            taken: &taken,
        };
        let routes: Vec<_> = std::iter::repeat_n((0, 100), 20).chain([(1, 30)]).collect();
        let candidates = [listed(network, &routes), listed(network, &routes)];
        for (kept_above, limited) in [(None, false), (Some(30), false), (Some(31), true)] {
            let run = solve(
                network,
                &candidates,
                &[None, kept_above],
                f64::INFINITY,
                usize::MAX,
            );
            assert_eq!((run.revenue, run.finished), (130, true));
            assert_eq!(run.limited, limited, "{kept_above:?}");
        }
    }
}
