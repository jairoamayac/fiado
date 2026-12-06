#![no_std]
//! YieldFeed: Etherfuse Stablebond yields on-chain. A relayer copies `current_basis_points`
//! from Etherfuse's public API (api.etherfuse.com/lookup/bonds/cost) for each bond
//! (CETES, TESOURO, USTRY...). Consumers (the credit pools) read (bps, timestamp) by symbol.
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, panic_with_error, Address, Env, Symbol};

/// Storage rent (Raven security checklist #8): keep live state from archiving.
/// ~1 ledger / 5 s -> 17_280 ledgers a day. Extend to 30 days whenever under 7.
const LEDGERS_DAY: u32 = 17_280;
const TTL_MIN: u32 = 7 * LEDGERS_DAY;
const TTL_MAX: u32 = 30 * LEDGERS_DAY;
fn bump(env: &Env) {
    env.storage().instance().extend_ttl(TTL_MIN, TTL_MAX);
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Rate {
    /// Annual yield in basis points (1188 = 11.88 %).
    pub bps: u32,
    pub timestamp: u64,
}

#[contracttype]
enum Key {
    Admin,
    Relayer,
    Rate(Symbol),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum FeedError {
    NoRate = 1,
    BadRate = 2,
}

#[contract]
pub struct YieldFeed;

#[contractimpl]
impl YieldFeed {
    pub fn __constructor(env: Env, admin: Address, relayer: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Relayer, &relayer);
    }

    pub fn set_relayer(env: Env, relayer: Address) {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        env.storage().instance().set(&Key::Relayer, &relayer);
    }

    pub fn set_rate(env: Env, bond: Symbol, bps: u32) {
        let relayer: Address = env.storage().instance().get(&Key::Relayer).unwrap();
        relayer.require_auth();
        // Sanity bound: no sovereign bond pays 100 %+.
        if bps > 10_000 {
            panic_with_error!(&env, FeedError::BadRate);
        }
        let r = Rate { bps, timestamp: env.ledger().timestamp() };
        env.storage().persistent().set(&Key::Rate(bond.clone()), &r);
        env.storage().persistent().extend_ttl(&Key::Rate(bond.clone()), TTL_MIN, TTL_MAX);
        bump(&env);
        env.events().publish((soroban_sdk::symbol_short!("rate"), bond), bps);
    }

    pub fn rate(env: Env, bond: Symbol) -> Rate {
        env.storage()
            .persistent()
            .get(&Key::Rate(bond))
            .unwrap_or_else(|| panic_with_error!(&env, FeedError::NoRate))
    }

    pub fn version(_env: Env) -> u32 {
        1
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{symbol_short, testutils::Address as _};

    #[test]
    fn only_relayer_sets_rates() {
        let env = Env::default();
        let admin = Address::generate(&env);
        let relayer = Address::generate(&env);
        let id = env.register(YieldFeed, (&admin, &relayer));
        let f = YieldFeedClient::new(&env, &id);
        // No auth at all: refused.
        assert!(f.try_set_rate(&symbol_short!("CETES"), &534).is_err());
        env.mock_all_auths();
        f.set_rate(&symbol_short!("CETES"), &534);
        assert_eq!(f.rate(&symbol_short!("CETES")).bps, 534);
        assert!(f.try_set_rate(&symbol_short!("CETES"), &20_000).is_err());
        assert!(f.try_rate(&symbol_short!("USTRY")).is_err());
    }
}
