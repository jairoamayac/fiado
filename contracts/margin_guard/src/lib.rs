#![no_std]
//! MarginGuard: the only place that turns an oracle price into a yes/no on new debt.
//! Stateless towards users: callers pass (collateral, debt); the guard prices them.
use soroban_sdk::{contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error, Address, Env};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[allow(dead_code)]
#[contractclient(name = "OracleClient")]
pub trait Oracle {
    fn lastprice(env: Env) -> PriceData;
}

const PRICE_SCALE: i128 = 10_000_000;
const BPS: i128 = 10_000;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Params {
    /// Minimum collateral/debt ratio for any NEW debt (bps). 15000 = 150 %.
    pub min_ratio_bps: i128,
    /// Below this ratio a position can be liquidated (bps). 12000 = 120 %.
    pub liq_ratio_bps: i128,
    /// Oldest price accepted for new debt, in seconds.
    pub max_age_secs: u64,
}

#[contracttype]
enum Key {
    Admin,
    Oracle,
    Params,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum GuardError {
    StalePrice = 1,
    BelowMinimumMargin = 2,
    BadParams = 3,
}

/// Storage rent (Raven security checklist #8): keep live state from archiving.
/// ~1 ledger / 5 s -> 17_280 ledgers a day. Extend to 30 days whenever under 7.
const LEDGERS_DAY: u32 = 17_280;
const TTL_MIN: u32 = 7 * LEDGERS_DAY;
const TTL_MAX: u32 = 30 * LEDGERS_DAY;
fn bump(env: &Env) {
    env.storage().instance().extend_ttl(TTL_MIN, TTL_MAX);
}

#[contract]
pub struct MarginGuard;

fn params(env: &Env) -> Params {
    env.storage().instance().get(&Key::Params).unwrap()
}

fn oracle(env: &Env) -> OracleClient<'_> {
    let id: Address = env.storage().instance().get(&Key::Oracle).unwrap();
    OracleClient::new(env, &id)
}

fn validate(env: &Env, p: &Params) {
    if p.liq_ratio_bps < BPS || p.min_ratio_bps <= p.liq_ratio_bps || p.max_age_secs == 0 {
        panic_with_error!(env, GuardError::BadParams);
    }
}

fn ratio_with(price: i128, collateral: i128, debt: i128) -> i128 {
    if debt <= 0 {
        return i128::MAX;
    }
    // value = collateral * price / scale ; ratio = value * BPS / debt (rounded down)
    collateral * price / PRICE_SCALE * BPS / debt
}

#[contractimpl]
impl MarginGuard {
    pub fn __constructor(
        env: Env,
        admin: Address,
        oracle: Address,
        min_ratio_bps: i128,
        liq_ratio_bps: i128,
        max_age_secs: u64,
    ) {
        let p = Params { min_ratio_bps, liq_ratio_bps, max_age_secs };
        validate(&env, &p);
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Oracle, &oracle);
        env.storage().instance().set(&Key::Params, &p);
    }

    /// Fresh price or panic. Used for anything that creates debt or releases collateral.
    pub fn fresh_price(env: Env) -> i128 {
        let d = oracle(&env).lastprice();
        let max_age = params(&env).max_age_secs;
        if env.ledger().timestamp().saturating_sub(d.timestamp) > max_age {
            panic_with_error!(&env, GuardError::StalePrice);
        }
        d.price
    }

    /// Collateral/debt ratio in bps at the latest price (no freshness check: read-only view).
    pub fn ratio(env: Env, collateral: i128, debt: i128) -> i128 {
        ratio_with(oracle(&env).lastprice().price, collateral, debt)
    }

    /// Panics unless `debt_after` keeps the position at or above the minimum margin.
    pub fn check_borrow(env: Env, collateral: i128, debt_after: i128) -> i128 {
        bump(&env); // on every payment: params and oracle link never archive
        let price = Self::fresh_price(env.clone());
        let r = ratio_with(price, collateral, debt_after);
        if r < params(&env).min_ratio_bps {
            panic_with_error!(&env, GuardError::BelowMinimumMargin);
        }
        r
    }

    /// Liquidations accept any price (a stale price must never block closing risk).
    pub fn is_liquidatable(env: Env, collateral: i128, debt: i128) -> bool {
        ratio_with(oracle(&env).lastprice().price, collateral, debt) < params(&env).liq_ratio_bps
    }

    /// How much collateral (in XLM units) is worth `usd_amount` at the latest price.
    pub fn collateral_for(env: Env, usd_amount: i128) -> i128 {
        usd_amount * PRICE_SCALE / oracle(&env).lastprice().price
    }

    pub fn params(env: Env) -> Params {
        params(&env)
    }

    pub fn set_params(env: Env, min_ratio_bps: i128, liq_ratio_bps: i128, max_age_secs: u64) {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        let p = Params { min_ratio_bps, liq_ratio_bps, max_age_secs };
        validate(&env, &p);
        env.storage().instance().set(&Key::Params, &p);
    }

    pub fn version(_env: Env) -> u32 {
        1
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger};

    fn setup(env: &Env) -> (MarginGuardClient<'_>, price_oracle::PriceOracleClient<'_>) {
        env.mock_all_auths();
        let admin = Address::generate(env);
        let o = env.register(price_oracle::PriceOracle, (&admin, &admin));
        let oc = price_oracle::PriceOracleClient::new(env, &o);
        oc.set_price(&2_000_000); // 0.20 USD/XLM
        let g = env.register(MarginGuard, (&admin, &o, 15_000i128, 12_000i128, 3_600u64));
        (MarginGuardClient::new(env, &g), oc)
    }

    #[test]
    fn ratio_reads_the_oracle() {
        let env = Env::default();
        let (g, _) = setup(&env);
        // 1,000 XLM at 0.20 = 200 USD ; debt 100 => 200 %
        assert_eq!(g.ratio(&1_000_0000000, &100_0000000), 20_000);
    }

    #[test]
    fn rejects_debt_below_minimum() {
        let env = Env::default();
        let (g, _) = setup(&env);
        assert!(g.try_check_borrow(&1_000_0000000, &134_0000000).is_err());
        assert_eq!(g.check_borrow(&1_000_0000000, &133_0000000), 15_037);
    }

    #[test]
    fn rejects_stale_price_for_new_debt() {
        let env = Env::default();
        let (g, _) = setup(&env);
        env.ledger().with_mut(|l| l.timestamp += 3_601);
        assert_eq!(
            g.try_check_borrow(&1_000_0000000, &10_0000000).err().unwrap().unwrap(),
            GuardError::StalePrice.into()
        );
    }

    #[test]
    fn price_drop_makes_position_liquidatable() {
        let env = Env::default();
        let (g, oc) = setup(&env);
        assert!(!g.is_liquidatable(&1_000_0000000, &130_0000000));
        oc.set_price(&1_500_000); // -25 %
        assert!(g.is_liquidatable(&1_000_0000000, &130_0000000));
    }
}
