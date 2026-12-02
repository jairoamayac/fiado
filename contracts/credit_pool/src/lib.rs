#![no_std]
//! CreditPool: savers deposit fUSD for shares; ONE wired borrower (the libreta) may draw.
//! assets = idle balance + outstanding (principal + fees owed). Fees raise the share price.
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, panic_with_error, token, Address, Env};

#[contracttype]
enum Key {
    Admin,
    Token,
    Borrower,
    Outstanding,
    TotalShares,
    Shares(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum PoolError {
    BorrowerNotSet = 1,
    BadAmount = 2,
    InsufficientLiquidity = 3,
    InsufficientShares = 4,
    BorrowerAlreadySet = 5,
}

#[contract]
pub struct CreditPool;

fn get_i(env: &Env, k: &Key) -> i128 {
    env.storage().instance().get(k).unwrap_or(0)
}

fn tok(env: &Env) -> token::Client<'_> {
    let t: Address = env.storage().instance().get(&Key::Token).unwrap();
    token::Client::new(env, &t)
}

fn borrower(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&Key::Borrower)
        .unwrap_or_else(|| panic_with_error!(env, PoolError::BorrowerNotSet))
}

fn total_assets(env: &Env) -> i128 {
    tok(env).balance(&env.current_contract_address()) + get_i(env, &Key::Outstanding)
}

#[contractimpl]
impl CreditPool {
    pub fn __constructor(env: Env, admin: Address, token: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Token, &token);
    }

    /// Wired once by Caatinga after deploy. Write-once: the admin cannot swap the borrower later.
    pub fn set_borrower(env: Env, borrower: Address) {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        // Write-once, but idempotent: re-running `ctg wire` with the same libreta is a no-op,
        // while pointing the pool at a different borrower still fails.
        if let Some(current) = env.storage().instance().get::<_, Address>(&Key::Borrower) {
            if current == borrower {
                return;
            }
            panic_with_error!(&env, PoolError::BorrowerAlreadySet);
        }
        env.storage().instance().set(&Key::Borrower, &borrower);
    }

    pub fn deposit(env: Env, lender: Address, amount: i128) -> i128 {
        lender.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, PoolError::BadAmount);
        }
        let ts = get_i(&env, &Key::TotalShares);
        let assets = total_assets(&env);
        let shares = if ts == 0 || assets == 0 { amount } else { amount * ts / assets };
        let sk = Key::Shares(lender.clone());
        let mine: i128 = env.storage().persistent().get(&sk).unwrap_or(0);
        env.storage().persistent().set(&sk, &(mine + shares));
        env.storage().instance().set(&Key::TotalShares, &(ts + shares));
        tok(&env).transfer(&lender, &env.current_contract_address(), &amount);
        shares
    }

    pub fn withdraw(env: Env, lender: Address, shares: i128) -> i128 {
        lender.require_auth();
        let sk = Key::Shares(lender.clone());
        let mine: i128 = env.storage().persistent().get(&sk).unwrap_or(0);
        if shares <= 0 || shares > mine {
            panic_with_error!(&env, PoolError::InsufficientShares);
        }
        let ts = get_i(&env, &Key::TotalShares);
        let amount = shares * total_assets(&env) / ts;
        let me = env.current_contract_address();
        if tok(&env).balance(&me) < amount {
            panic_with_error!(&env, PoolError::InsufficientLiquidity);
        }
        env.storage().persistent().set(&sk, &(mine - shares));
        env.storage().instance().set(&Key::TotalShares, &(ts - shares));
        tok(&env).transfer(&me, &lender, &amount);
        amount
    }

    /// Only the wired borrower. When the libreta calls this directly, its own address is
    /// authorized by the host automatically (invoker auth) — no signature involved.
    pub fn borrow(env: Env, to: Address, amount: i128, fee: i128) {
        borrower(&env).require_auth();
        if amount <= 0 || fee < 0 {
            panic_with_error!(&env, PoolError::BadAmount);
        }
        let me = env.current_contract_address();
        if tok(&env).balance(&me) < amount {
            panic_with_error!(&env, PoolError::InsufficientLiquidity);
        }
        let out = get_i(&env, &Key::Outstanding);
        env.storage().instance().set(&Key::Outstanding, &(out + amount + fee));
        tok(&env).transfer(&me, &to, &amount);
    }

    /// Accounting only: the borrower has already moved `amount` fUSD into the pool.
    pub fn repaid(env: Env, amount: i128) {
        borrower(&env).require_auth();
        let out = get_i(&env, &Key::Outstanding);
        if amount <= 0 || amount > out {
            panic_with_error!(&env, PoolError::BadAmount);
        }
        env.storage().instance().set(&Key::Outstanding, &(out - amount));
    }

    pub fn total_assets(env: Env) -> i128 {
        total_assets(&env)
    }

    pub fn outstanding(env: Env) -> i128 {
        get_i(&env, &Key::Outstanding)
    }

    pub fn shares(env: Env, lender: Address) -> i128 {
        env.storage().persistent().get(&Key::Shares(lender)).unwrap_or(0)
    }

    pub fn borrower(env: Env) -> Option<Address> {
        env.storage().instance().get(&Key::Borrower)
    }

    pub fn version(_env: Env) -> u32 {
        1
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, String};

    #[test]
    fn stranger_cannot_borrow_and_borrower_is_write_once() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let t = env.register(test_token::TestToken, (&admin, String::from_str(&env, "Fiado Dollar"), String::from_str(&env, "fUSD"), 1_000_0000000i128));
        let p = env.register(CreditPool, (&admin, &t));
        let pool = CreditPoolClient::new(&env, &p);
        let libreta = Address::generate(&env);
        let thief = Address::generate(&env);
        test_token::TestTokenClient::new(&env, &t).mint(&admin, &1_000);
        pool.deposit(&admin, &1_000);
        pool.set_borrower(&libreta);
        // Idempotent: wiring again with the same libreta succeeds (so `ctg wire` can be re-run)...
        pool.set_borrower(&libreta);
        // ...but redirecting the pool to anyone else is refused.
        assert!(pool.try_set_borrower(&thief).is_err());
        assert_eq!(pool.borrower(), Some(libreta.clone()));

        // Real auth check (no mocks): a signature from `thief` does not satisfy `libreta`.
        env.set_auths(&[]);
        assert!(pool.try_borrow(&thief, &100, &0).is_err());
    }
}
