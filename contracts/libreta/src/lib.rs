#![no_std]
//! Libreta: the "fiado" notebook. Holds each user's BTC collateral, enforces their mandate,
//! borrows exactly what each payment needs from the CreditPool, and keeps the statement.
use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error, token, Address, Env, Symbol, Vec,
};

#[allow(dead_code)]
#[contractclient(name = "GuardClient")]
pub trait Guard {
    fn check_borrow(env: Env, collateral: i128, debt_after: i128) -> i128;
    fn is_liquidatable(env: Env, collateral: i128, debt: i128) -> bool;
    fn collateral_for(env: Env, usd_amount: i128) -> i128;
    fn ratio(env: Env, collateral: i128, debt: i128) -> i128;
}

#[allow(dead_code)]
#[contractclient(name = "PoolClient")]
pub trait Pool {
    fn borrow(env: Env, to: Address, amount: i128, fee: i128);
    fn repaid(env: Env, amount: i128);
}

const BPS: i128 = 10_000;
const DAY: u64 = 86_400;
/// Storage rent (Raven security checklist #8): keep live state from archiving.
/// ~1 ledger / 5 s -> 17_280 ledgers a day. Extend to 30 days whenever under 7.
const LEDGERS_DAY: u32 = 17_280;
const TTL_MIN: u32 = 7 * LEDGERS_DAY;
const TTL_MAX: u32 = 30 * LEDGERS_DAY;
fn bump(env: &Env) {
    env.storage().instance().extend_ttl(TTL_MIN, TTL_MAX);
}
fn keep(env: &Env, k: &Key) {
    env.storage().persistent().extend_ttl(k, TTL_MIN, TTL_MAX);
    bump(env);
}
const MAX_LINES: u32 = 50;
const LIQ_BONUS_BPS: i128 = 500; // 5 %
const CLOSE_FACTOR_BPS: i128 = 5_000; // at most 50 % of the debt per liquidation

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq, Default)]
pub struct Position {
    pub collateral: i128,
    pub debt: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Mandate {
    pub per_payment_cap: i128,
    pub daily_cap: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Line {
    pub payee: Address,
    pub amount: i128,
    pub fee: i128,
    pub memo: Symbol,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub collateral_token: Address,
    pub stable_token: Address,
    pub pool: Address,
    pub guard: Address,
    pub fee_bps: i128,
}

#[contracttype]
enum Key {
    Config,
    Pos(Address),
    Mandate(Address),
    Spent(Address), // (day, spent)
    Lines(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum LibretaError {
    BadAmount = 1,
    NoMandate = 2,
    OverPaymentCap = 3,
    OverDailyCap = 4,
    NotLiquidatable = 5,
    OverCloseFactor = 6,
    InsufficientCollateral = 7,
    BadFee = 8,
}

#[contract]
pub struct Libreta;

fn cfg(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

fn pos(env: &Env, user: &Address) -> Position {
    env.storage().persistent().get(&Key::Pos(user.clone())).unwrap_or_default()
}

fn save_pos(env: &Env, user: &Address, p: &Position) {
    env.storage().persistent().set(&Key::Pos(user.clone()), p);
    keep(env, &Key::Pos(user.clone()));
}

fn positive(env: &Env, amount: i128) {
    if amount <= 0 {
        panic_with_error!(env, LibretaError::BadAmount);
    }
}

/// Pull `amount` fUSD from `from` into the pool and tell the pool it was repaid.
fn settle_debt(env: &Env, c: &Config, from: &Address, amount: i128) {
    token::Client::new(env, &c.stable_token).transfer(from, &c.pool, &amount);
    PoolClient::new(env, &c.pool).repaid(&amount);
}

#[contractimpl]
impl Libreta {
    pub fn __constructor(
        env: Env,
        collateral_token: Address,
        stable_token: Address,
        pool: Address,
        guard: Address,
        fee_bps: i128,
    ) {
        if !(0..=1_000).contains(&fee_bps) {
            panic_with_error!(&env, LibretaError::BadFee);
        }
        let c = Config { collateral_token, stable_token, pool, guard, fee_bps };
        env.storage().instance().set(&Key::Config, &c);
    }

    pub fn deposit(env: Env, user: Address, amount: i128) {
        user.require_auth();
        positive(&env, amount);
        let c = cfg(&env);
        let mut p = pos(&env, &user);
        p.collateral += amount;
        save_pos(&env, &user, &p);
        token::Client::new(&env, &c.collateral_token).transfer(&user, &env.current_contract_address(), &amount);
    }

    pub fn set_mandate(env: Env, user: Address, per_payment_cap: i128, daily_cap: i128) {
        user.require_auth();
        positive(&env, per_payment_cap);
        if daily_cap < per_payment_cap {
            panic_with_error!(&env, LibretaError::BadAmount);
        }
        let mk = Key::Mandate(user);
        env.storage().persistent().set(&mk, &Mandate { per_payment_cap, daily_cap });
        keep(&env, &mk);
    }

    /// Pay `payee` in fUSD by borrowing exactly `amount` against the user's BTC.
    pub fn pay(env: Env, user: Address, payee: Address, amount: i128, memo: Symbol) -> Line {
        user.require_auth();
        positive(&env, amount);
        let c = cfg(&env);

        // 1. Mandate (caps) — enforced here, not in the UI.
        let m: Mandate = env
            .storage()
            .persistent()
            .get(&Key::Mandate(user.clone()))
            .unwrap_or_else(|| panic_with_error!(&env, LibretaError::NoMandate));
        if amount > m.per_payment_cap {
            panic_with_error!(&env, LibretaError::OverPaymentCap);
        }
        let today = env.ledger().timestamp() / DAY;
        let sk = Key::Spent(user.clone());
        let (day, spent): (u64, i128) = env.storage().persistent().get(&sk).unwrap_or((today, 0));
        let spent = if day == today { spent } else { 0 };
        if spent + amount > m.daily_cap {
            panic_with_error!(&env, LibretaError::OverDailyCap);
        }

        // 2. Margin — the guard prices the position with a fresh oracle price.
        let fee = amount * c.fee_bps / BPS;
        let mut p = pos(&env, &user);
        let debt_after = p.debt + amount + fee;
        GuardClient::new(&env, &c.guard).check_borrow(&p.collateral, &debt_after);

        // 3. Effects before interactions.
        p.debt = debt_after;
        save_pos(&env, &user, &p);
        env.storage().persistent().set(&sk, &(today, spent + amount));
        keep(&env, &sk);
        keep(&env, &Key::Mandate(user.clone()));
        let line = Line { payee: payee.clone(), amount, fee, memo, timestamp: env.ledger().timestamp() };
        let lk = Key::Lines(user.clone());
        let mut lines: Vec<Line> = env.storage().persistent().get(&lk).unwrap_or(Vec::new(&env));
        if lines.len() >= MAX_LINES {
            lines.pop_front();
        }
        lines.push_back(line.clone());
        env.storage().persistent().set(&lk, &lines);
        keep(&env, &lk);

        // 4. Interaction: the pool pays the payee directly. The libreta is the direct caller,
        //    so the pool's `borrower.require_auth()` is satisfied by invoker auth.
        PoolClient::new(&env, &c.pool).borrow(&payee, &amount, &fee);
        env.events().publish((soroban_sdk::symbol_short!("pay"), user, payee), amount);
        line
    }

    /// Anyone (`from`) can repay a user's debt — the user, a friend, or a keeper.
    pub fn repay(env: Env, from: Address, user: Address, amount: i128) -> i128 {
        from.require_auth();
        positive(&env, amount);
        let c = cfg(&env);
        let mut p = pos(&env, &user);
        let amount = amount.min(p.debt);
        positive(&env, amount);
        p.debt -= amount;
        save_pos(&env, &user, &p);
        settle_debt(&env, &c, &from, amount);
        amount
    }

    pub fn withdraw(env: Env, user: Address, amount: i128) {
        user.require_auth();
        positive(&env, amount);
        let c = cfg(&env);
        let mut p = pos(&env, &user);
        if amount > p.collateral {
            panic_with_error!(&env, LibretaError::InsufficientCollateral);
        }
        p.collateral -= amount;
        if p.debt > 0 {
            GuardClient::new(&env, &c.guard).check_borrow(&p.collateral, &p.debt);
        }
        save_pos(&env, &user, &p);
        token::Client::new(&env, &c.collateral_token).transfer(&env.current_contract_address(), &user, &amount);
    }

    /// Permissionless "cobro": repay up to 50 % of an unhealthy debt, receive BTC + 5 %.
    pub fn liquidate(env: Env, liquidator: Address, user: Address, amount: i128) -> i128 {
        liquidator.require_auth();
        positive(&env, amount);
        let c = cfg(&env);
        let guard = GuardClient::new(&env, &c.guard);
        let mut p = pos(&env, &user);
        if !guard.is_liquidatable(&p.collateral, &p.debt) {
            panic_with_error!(&env, LibretaError::NotLiquidatable);
        }
        if amount > p.debt * CLOSE_FACTOR_BPS / BPS {
            panic_with_error!(&env, LibretaError::OverCloseFactor);
        }
        let seize = guard
            .collateral_for(&(amount * (BPS + LIQ_BONUS_BPS) / BPS))
            .min(p.collateral);
        p.debt -= amount;
        p.collateral -= seize;
        save_pos(&env, &user, &p);
        settle_debt(&env, &c, &liquidator, amount);
        token::Client::new(&env, &c.collateral_token).transfer(&env.current_contract_address(), &liquidator, &seize);
        env.events().publish((soroban_sdk::symbol_short!("cobro"), user, liquidator), seize);
        seize
    }

    pub fn position(env: Env, user: Address) -> Position {
        pos(&env, &user)
    }

    /// Collateral/debt ratio in bps (i128::MAX when there is no debt).
    pub fn health(env: Env, user: Address) -> i128 {
        let p = pos(&env, &user);
        GuardClient::new(&env, &cfg(&env).guard).ratio(&p.collateral, &p.debt)
    }

    pub fn mandate(env: Env, user: Address) -> Option<Mandate> {
        env.storage().persistent().get(&Key::Mandate(user))
    }

    pub fn statement(env: Env, user: Address) -> Vec<Line> {
        env.storage().persistent().get(&Key::Lines(user)).unwrap_or(Vec::new(&env))
    }

    pub fn config(env: Env) -> Config {
        cfg(&env)
    }

    pub fn version(_env: Env) -> u32 {
        1
    }
}

#[cfg(test)]
mod test;
