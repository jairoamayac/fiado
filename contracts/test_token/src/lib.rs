#![no_std]
//! Minimal SEP-41 test token (deployed twice: tBTC collateral and fUSD) with admin mint and a one-time faucet.
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, panic_with_error, Address, Env, String};

const DAY_LEDGERS: u32 = 17_280;
const BUMP: u32 = 30 * DAY_LEDGERS;

#[contracttype]
enum Key {
    Admin,
    Meta,
    Balance(Address),
    Allowance(Address, Address),
    FaucetUsed(Address),
}

#[contracttype]
#[derive(Clone)]
struct AllowanceValue {
    amount: i128,
    expiration_ledger: u32,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum TokenError {
    NegativeAmount = 1,
    InsufficientBalance = 2,
    InsufficientAllowance = 3,
    FaucetAlreadyUsed = 4,
    BadExpiration = 5,
}

#[contract]
pub struct TestToken;

fn balance_of(env: &Env, id: &Address) -> i128 {
    let key = Key::Balance(id.clone());
    let b: Option<i128> = env.storage().persistent().get(&key);
    if b.is_some() {
        env.storage().persistent().extend_ttl(&key, BUMP, BUMP);
    }
    b.unwrap_or(0)
}

fn set_balance(env: &Env, id: &Address, amount: i128) {
    let key = Key::Balance(id.clone());
    env.storage().persistent().set(&key, &amount);
    env.storage().persistent().extend_ttl(&key, BUMP, BUMP);
}

fn check_nonneg(env: &Env, amount: i128) {
    if amount < 0 {
        panic_with_error!(env, TokenError::NegativeAmount);
    }
}

fn move_funds(env: &Env, from: &Address, to: &Address, amount: i128) {
    check_nonneg(env, amount);
    let fb = balance_of(env, from);
    if fb < amount {
        panic_with_error!(env, TokenError::InsufficientBalance);
    }
    set_balance(env, from, fb - amount);
    set_balance(env, to, balance_of(env, to) + amount);
}

fn read_allowance(env: &Env, from: &Address, spender: &Address) -> AllowanceValue {
    let v: Option<AllowanceValue> = env
        .storage()
        .temporary()
        .get(&Key::Allowance(from.clone(), spender.clone()));
    match v {
        Some(a) if a.expiration_ledger >= env.ledger().sequence() => a,
        _ => AllowanceValue { amount: 0, expiration_ledger: 0 },
    }
}

fn spend_allowance(env: &Env, from: &Address, spender: &Address, amount: i128) {
    let a = read_allowance(env, from, spender);
    if a.amount < amount {
        panic_with_error!(env, TokenError::InsufficientAllowance);
    }
    env.storage().temporary().set(
        &Key::Allowance(from.clone(), spender.clone()),
        &AllowanceValue { amount: a.amount - amount, expiration_ledger: a.expiration_ledger },
    );
}

fn mint_to(env: &Env, to: &Address, amount: i128) {
    check_nonneg(env, amount);
    set_balance(env, to, balance_of(env, to) + amount);
    env.events().publish((soroban_sdk::symbol_short!("mint"), to.clone()), amount);
}

#[contractimpl]
impl TestToken {
    pub fn __constructor(env: Env, admin: Address, name: String, symbol: String, faucet_amount: i128) {
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Meta, &(name, symbol, faucet_amount));
    }

    pub fn mint(env: Env, to: Address, amount: i128) {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        mint_to(&env, &to, amount);
    }

    /// One-time `faucet_amount` per address so anyone can try the demo.
    pub fn faucet(env: Env, to: Address) {
        to.require_auth();
        let key = Key::FaucetUsed(to.clone());
        if env.storage().persistent().has(&key) {
            panic_with_error!(&env, TokenError::FaucetAlreadyUsed);
        }
        env.storage().persistent().set(&key, &true);
        let (_, _, amount): (String, String, i128) = env.storage().instance().get(&Key::Meta).unwrap();
        mint_to(&env, &to, amount);
    }

    // ---- SEP-41 ----
    pub fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        read_allowance(&env, &from, &spender).amount
    }

    pub fn approve(env: Env, from: Address, spender: Address, amount: i128, expiration_ledger: u32) {
        from.require_auth();
        check_nonneg(&env, amount);
        if amount > 0 && expiration_ledger < env.ledger().sequence() {
            panic_with_error!(&env, TokenError::BadExpiration);
        }
        let key = Key::Allowance(from.clone(), spender.clone());
        env.storage()
            .temporary()
            .set(&key, &AllowanceValue { amount, expiration_ledger });
        if amount > 0 {
            let live = expiration_ledger - env.ledger().sequence();
            env.storage().temporary().extend_ttl(&key, live, live);
        }
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        balance_of(&env, &id)
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        move_funds(&env, &from, &to, amount);
        env.events().publish((soroban_sdk::symbol_short!("transfer"), from, to), amount);
    }

    pub fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        spender.require_auth();
        spend_allowance(&env, &from, &spender, amount);
        move_funds(&env, &from, &to, amount);
        env.events().publish((soroban_sdk::symbol_short!("transfer"), from, to), amount);
    }

    pub fn burn(env: Env, from: Address, amount: i128) {
        from.require_auth();
        check_nonneg(&env, amount);
        let b = balance_of(&env, &from);
        if b < amount {
            panic_with_error!(&env, TokenError::InsufficientBalance);
        }
        set_balance(&env, &from, b - amount);
    }

    pub fn burn_from(env: Env, spender: Address, from: Address, amount: i128) {
        spender.require_auth();
        spend_allowance(&env, &from, &spender, amount);
        let b = balance_of(&env, &from);
        if b < amount {
            panic_with_error!(&env, TokenError::InsufficientBalance);
        }
        set_balance(&env, &from, b - amount);
    }

    pub fn decimals(_env: Env) -> u32 {
        7
    }

    pub fn name(env: Env) -> String {
        let (n, _, _): (String, String, i128) = env.storage().instance().get(&Key::Meta).unwrap();
        n
    }

    pub fn symbol(env: Env) -> String {
        let (_, s, _): (String, String, i128) = env.storage().instance().get(&Key::Meta).unwrap();
        s
    }
}
