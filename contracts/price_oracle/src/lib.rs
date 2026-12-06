#![no_std]
//! BTC/USD price feed. A single relayer pushes prices; consumers read (price, timestamp).
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, panic_with_error, Address, Env};

/// Prices carry 7 decimals: 1 BTC = `price / 10^7` USD.
pub const PRICE_DECIMALS: u32 = 7;

/// Circuit breaker: one relayer update may move the price at most 30 %. Inspired by the
/// Feb-2026 USTRY/Reflector manipulation (YieldBlox pool): a single DEX trade pushed a feed
/// ~100x and the wrapper only compared against the previous window. BTC never moves 30 % in
/// the relayer's 5-minute cadence, so a larger jump is treated as an attack and refused.
pub const MAX_JUMP_BPS: i128 = 3_000;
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
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contracttype]
enum Key {
    Admin,
    Relayer,
    Last,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum OracleError {
    NoPrice = 1,
    BadPrice = 2,
    PriceJump = 3,
}

#[contract]
pub struct PriceOracle;

#[contractimpl]
impl PriceOracle {
    pub fn __constructor(env: Env, admin: Address, relayer: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Relayer, &relayer);
    }

    pub fn set_relayer(env: Env, relayer: Address) {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        env.storage().instance().set(&Key::Relayer, &relayer);
    }

    pub fn set_price(env: Env, price: i128) {
        let relayer: Address = env.storage().instance().get(&Key::Relayer).unwrap();
        relayer.require_auth();
        if price <= 0 {
            panic_with_error!(&env, OracleError::BadPrice);
        }
        if let Some(last) = env.storage().instance().get::<_, PriceData>(&Key::Last) {
            let diff = if price > last.price { price - last.price } else { last.price - price };
            if diff * 10_000 > last.price * MAX_JUMP_BPS {
                panic_with_error!(&env, OracleError::PriceJump);
            }
        }
        Self::store(&env, price, soroban_sdk::symbol_short!("price"));
    }

    /// Admin-only escape hatch past the circuit breaker (a real 30 %+ move, or the demo's
    /// "bitcoin crash"). Emits its own event so every override is visible on-chain.
    pub fn override_price(env: Env, price: i128) {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        if price <= 0 {
            panic_with_error!(&env, OracleError::BadPrice);
        }
        Self::store(&env, price, soroban_sdk::symbol_short!("override"));
    }

    fn store(env: &Env, price: i128, topic: soroban_sdk::Symbol) {
        let data = PriceData { price, timestamp: env.ledger().timestamp() };
        env.storage().instance().set(&Key::Last, &data);
        bump(env);
        env.events().publish((topic,), price);
    }

    pub fn lastprice(env: Env) -> PriceData {
        env.storage()
            .instance()
            .get(&Key::Last)
            .unwrap_or_else(|| panic_with_error!(&env, OracleError::NoPrice))
    }

    pub fn decimals(_env: Env) -> u32 {
        PRICE_DECIMALS
    }

    pub fn version(_env: Env) -> u32 {
        1
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn only_relayer_can_set_price() {
        let env = Env::default();
        let admin = Address::generate(&env);
        let relayer = Address::generate(&env);
        let id = env.register(PriceOracle, (&admin, &relayer));
        let c = PriceOracleClient::new(&env, &id);
        // No auth mocked: must fail.
        assert!(c.try_set_price(&1_000_000).is_err());
        env.mock_all_auths();
        c.set_price(&1_000_000);
        assert_eq!(env.auths()[0].0, relayer);
        assert_eq!(c.lastprice().price, 1_000_000);
    }

    #[test]
    fn circuit_breaker_refuses_manipulated_jumps() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let relayer = Address::generate(&env);
        let c = PriceOracleClient::new(&env, &env.register(PriceOracle, (&admin, &relayer)));
        c.set_price(&1_000_000);
        c.set_price(&1_250_000); // +25 %: fine
        // USTRY-style attack: a 100x print is refused, the last good price stays.
        assert_eq!(c.try_set_price(&125_000_000).err(), Some(Ok(OracleError::PriceJump.into())));
        assert!(c.try_set_price(&800_000).is_err()); // -36 %: refused too
        assert_eq!(c.lastprice().price, 1_250_000);
        // Only the admin can force a big move, and it is logged as an override.
        c.override_price(&600_000);
        assert_eq!(c.lastprice().price, 600_000);
        env.set_auths(&[]);
        assert!(c.try_override_price(&1).is_err());
    }
}
