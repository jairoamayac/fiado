#![no_std]
//! BTC/USD price feed. A single relayer pushes prices; consumers read (price, timestamp).
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, panic_with_error, Address, Env};

/// Prices carry 7 decimals: 1 BTC = `price / 10^7` USD.
pub const PRICE_DECIMALS: u32 = 7;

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
        let data = PriceData { price, timestamp: env.ledger().timestamp() };
        env.storage().instance().set(&Key::Last, &data);
        env.events().publish((soroban_sdk::symbol_short!("price"),), price);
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
}
