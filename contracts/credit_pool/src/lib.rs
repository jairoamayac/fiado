#![no_std]
//! CreditPool: savers deposit fUSD for shares; ONE wired borrower (the libreta) may draw.
//! assets = idle balance + outstanding (principal + fees owed) + dollars supplied to Blend.
//! Fees and Blend interest raise the share price.
//!
//! Yield integrations (both optional, wired by `ctg wire`):
//! - Blend: idle dollars are supplied to a Blend lending pool (`invest`) and pulled back
//!   automatically when a payment or a withdrawal needs them.
//! - Etherfuse: `benchmark(bond)` reads Stablebond yields (CETES, TESOURO, USTRY) from the
//!   yield_feed contract, so savers can compare what their dollars earn here.
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, token, vec, Address, Env,
    IntoVal, Symbol,
};

pub mod blend {
    soroban_sdk::contractimport!(file = "../../vendor/blend_pool.wasm");
}

/// Blend v2 fixed-point scale for b_rate / d_rate.
const SCALAR_12: i128 = 1_000_000_000_000;
const SUPPLY: u32 = 0;
/// Storage rent (Raven security checklist #8): keep live state from archiving.
/// ~1 ledger / 5 s -> 17_280 ledgers a day. Extend to 30 days whenever under 7.
const LEDGERS_DAY: u32 = 17_280;
const TTL_MIN: u32 = 7 * LEDGERS_DAY;
const TTL_MAX: u32 = 30 * LEDGERS_DAY;
fn bump(env: &Env) {
    env.storage().instance().extend_ttl(TTL_MIN, TTL_MAX);
}

/// At most 80 % of the pool's assets may sit in Blend: the rest stays liquid for payments.
pub const MAX_INVEST_BPS: i128 = 8_000;
const WITHDRAW: u32 = 1;

#[contracttype]
enum Key {
    Admin,
    Token,
    Borrower,
    Outstanding,
    TotalShares,
    Shares(Address),
    Strategy,
    Feed,
    Paused,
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
    NoStrategy = 6,
    NoFeed = 7,
    InvestCap = 8,
    Paused = 9,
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

/// Emergency stop (checklist: "pause for value-bearing contracts"). While paused no new
/// credit is opened and nothing goes to Blend; savers can still withdraw and borrowers repay.
fn not_paused(env: &Env) {
    if env.storage().instance().get(&Key::Paused).unwrap_or(false) {
        panic_with_error!(env, PoolError::Paused);
    }
}

fn admin(env: &Env) -> Address {
    env.storage().instance().get(&Key::Admin).unwrap()
}

fn strategy(env: &Env) -> Option<blend::Client<'_>> {
    env.storage()
        .instance()
        .get::<_, Address>(&Key::Strategy)
        .map(|a| blend::Client::new(env, &a))
}

/// Dollars currently supplied to Blend: our b-tokens times Blend's b_rate.
/// Uses `try_` calls: if Blend is paused, frozen or upgraded away (cf. the Aug-2026 Comet
/// incident that forced Blend v2's wind-down), a panic here would brick deposits, payments
/// and withdrawals. Instead the position counts as 0 until Blend answers again.
fn invested(env: &Env) -> i128 {
    let Some(b) = strategy(env) else { return 0 };
    let t: Address = env.storage().instance().get(&Key::Token).unwrap();
    let Ok(Ok(r)) = b.try_get_reserve(&t) else { return 0 };
    let Ok(Ok(p)) = b.try_get_positions(&env.current_contract_address()) else { return 0 };
    p.supply.get(r.config.index).unwrap_or(0) * r.data.b_rate / SCALAR_12
}

fn total_assets(env: &Env) -> i128 {
    tok(env).balance(&env.current_contract_address()) + get_i(env, &Key::Outstanding) + invested(env)
}

/// Supply `amount` to Blend. Blend pulls the tokens with `transfer(pool, blend, amount)`; that
/// call is one level below us, so invoker auth does not cover it: we pre-authorize exactly it.
fn supply_to_blend(env: &Env, b: &blend::Client, amount: i128) {
    let me = env.current_contract_address();
    let t: Address = env.storage().instance().get(&Key::Token).unwrap();
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: t.clone(),
                fn_name: Symbol::new(env, "transfer"),
                args: (me.clone(), b.address.clone(), amount).into_val(env),
            },
            sub_invocations: vec![env],
        }),
    ]);
    b.submit(&me, &me, &me, &vec![env, blend::Request { address: t, amount, request_type: SUPPLY }]);
    env.events().publish((symbol_short!("invest"),), amount);
}

fn withdraw_from_blend(env: &Env, b: &blend::Client, amount: i128) {
    let me = env.current_contract_address();
    let t: Address = env.storage().instance().get(&Key::Token).unwrap();
    b.submit(&me, &me, &me, &vec![env, blend::Request { address: t, amount, request_type: WITHDRAW }]);
    env.events().publish((symbol_short!("divest"),), amount);
}

/// Make sure `amount` is liquid: pull the shortfall back from Blend if needed.
fn ensure_liquid(env: &Env, amount: i128) {
    let me = env.current_contract_address();
    let bal = tok(env).balance(&me);
    if bal >= amount {
        return;
    }
    if let Some(b) = strategy(env) {
        let short = amount - bal;
        if invested(env) >= short {
            withdraw_from_blend(env, &b, short);
        }
    }
    if tok(env).balance(&me) < amount {
        panic_with_error!(env, PoolError::InsufficientLiquidity);
    }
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
        not_paused(&env);
        if amount <= 0 {
            panic_with_error!(&env, PoolError::BadAmount);
        }
        let ts = get_i(&env, &Key::TotalShares);
        let assets = total_assets(&env);
        let shares = if ts == 0 || assets == 0 { amount } else { amount * ts / assets };
        let sk = Key::Shares(lender.clone());
        let mine: i128 = env.storage().persistent().get(&sk).unwrap_or(0);
        env.storage().persistent().set(&sk, &(mine + shares));
        env.storage().persistent().extend_ttl(&sk, TTL_MIN, TTL_MAX);
        bump(&env);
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
        ensure_liquid(&env, amount);
        env.storage().persistent().set(&sk, &(mine - shares));
        if mine - shares > 0 {
            env.storage().persistent().extend_ttl(&sk, TTL_MIN, TTL_MAX);
        }
        bump(&env);
        env.storage().instance().set(&Key::TotalShares, &(ts - shares));
        tok(&env).transfer(&me, &lender, &amount);
        amount
    }

    /// Only the wired borrower. When the libreta calls this directly, its own address is
    /// authorized by the host automatically (invoker auth) — no signature involved.
    pub fn borrow(env: Env, to: Address, amount: i128, fee: i128) {
        borrower(&env).require_auth();
        not_paused(&env);
        bump(&env);
        if amount <= 0 || fee < 0 {
            panic_with_error!(&env, PoolError::BadAmount);
        }
        let me = env.current_contract_address();
        ensure_liquid(&env, amount);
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

    /// Wired by `ctg wire`: the Blend pool where idle dollars earn interest.
    pub fn set_strategy(env: Env, blend_pool: Address) {
        admin(&env).require_auth();
        env.storage().instance().set(&Key::Strategy, &blend_pool);
    }

    /// Wired by `ctg wire`: the Etherfuse yield feed.
    pub fn set_feed(env: Env, feed: Address) {
        admin(&env).require_auth();
        env.storage().instance().set(&Key::Feed, &feed);
    }

    /// Admin moves idle dollars into Blend (keeps whatever stays liquid for payments).
    pub fn invest(env: Env, amount: i128) {
        admin(&env).require_auth();
        not_paused(&env);
        let b = strategy(&env).unwrap_or_else(|| panic_with_error!(&env, PoolError::NoStrategy));
        if amount <= 0 || amount > tok(&env).balance(&env.current_contract_address()) {
            panic_with_error!(&env, PoolError::BadAmount);
        }
        if (invested(&env) + amount) * 10_000 > total_assets(&env) * MAX_INVEST_BPS {
            panic_with_error!(&env, PoolError::InvestCap);
        }
        supply_to_blend(&env, &b, amount);
    }

    /// Admin pulls dollars back from Blend.
    pub fn divest(env: Env, amount: i128) {
        admin(&env).require_auth();
        let b = strategy(&env).unwrap_or_else(|| panic_with_error!(&env, PoolError::NoStrategy));
        if amount <= 0 || amount > invested(&env) {
            panic_with_error!(&env, PoolError::BadAmount);
        }
        withdraw_from_blend(&env, &b, amount);
    }

    pub fn set_paused(env: Env, paused: bool) {
        admin(&env).require_auth();
        env.storage().instance().set(&Key::Paused, &paused);
        env.events().publish((symbol_short!("paused"),), paused);
    }

    pub fn paused(env: Env) -> bool {
        env.storage().instance().get(&Key::Paused).unwrap_or(false)
    }

    pub fn invested(env: Env) -> i128 {
        invested(&env)
    }

    pub fn strategy(env: Env) -> Option<Address> {
        env.storage().instance().get(&Key::Strategy)
    }

    /// Etherfuse Stablebond yield (bps, timestamp) read cross-contract from the yield feed.
    pub fn benchmark(env: Env, bond: Symbol) -> (u32, u64) {
        let feed: Address = env
            .storage()
            .instance()
            .get(&Key::Feed)
            .unwrap_or_else(|| panic_with_error!(&env, PoolError::NoFeed));
        let r: yield_feed_types::Rate = env.invoke_contract(&feed, &Symbol::new(&env, "rate"), vec![&env, bond.into_val(&env)]);
        (r.bps, r.timestamp)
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
        2
    }
}

/// Mirror of yield_feed::Rate (same XDR shape) so the pool does not link the feed crate.
mod yield_feed_types {
    #[soroban_sdk::contracttype]
    #[derive(Clone, Debug, Eq, PartialEq)]
    pub struct Rate {
        pub bps: u32,
        pub timestamp: u64,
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

    /// Minimal stand-in for a Blend v2 pool: same function names and XDR types.
    mod mock_blend {
        use crate::blend::{Positions, Request, Reserve, ReserveConfig, ReserveData};
        use soroban_sdk::{contract, contractimpl, token, Address, Env, Map, Vec};
        pub const B_RATE: i128 = 1_100_000_000_000; // 1 b-token = 1.10 dollars
        #[contract]
        pub struct MockBlend;
        #[contractimpl]
        impl MockBlend {
            pub fn __constructor(env: Env, asset: Address) {
                env.storage().instance().set(&0u32, &asset);
            }
            pub fn get_reserve(env: Env, asset: Address) -> Reserve {
                Reserve {
                    asset,
                    config: ReserveConfig { c_factor: 0, decimals: 7, enabled: true, index: 3, l_factor: 0, max_util: 0, r_base: 0, r_one: 0, r_three: 0, r_two: 0, reactivity: 0, supply_cap: i128::MAX, util: 0 },
                    data: ReserveData { b_rate: B_RATE, b_supply: 0, backstop_credit: 0, d_rate: 0, d_supply: 0, ir_mod: 0, last_time: 0 },
                    scalar: 10_000_000,
                }
            }
            pub fn get_positions(env: Env, address: Address) -> Positions {
                let mut supply = Map::new(&env);
                let b: i128 = env.storage().persistent().get(&address).unwrap_or(0);
                if b > 0 { supply.set(3u32, b); }
                Positions { collateral: Map::new(&env), liabilities: Map::new(&env), supply }
            }
            pub fn submit(env: Env, from: Address, spender: Address, to: Address, requests: Vec<Request>) -> Positions {
                from.require_auth();
                spender.require_auth();
                let asset: Address = env.storage().instance().get(&0u32).unwrap();
                let t = token::Client::new(&env, &asset);
                let me = env.current_contract_address();
                for r in requests.iter() {
                    let b: i128 = env.storage().persistent().get(&from).unwrap_or(0);
                    if r.request_type == 0 {
                        t.transfer(&spender, &me, &r.amount);
                        env.storage().persistent().set(&from, &(b + r.amount * 1_000_000_000_000 / B_RATE));
                    } else {
                        let burn = (r.amount * 1_000_000_000_000 + B_RATE - 1) / B_RATE;
                        assert!(burn <= b, "not enough supplied");
                        env.storage().persistent().set(&from, &(b - burn));
                        t.transfer(&me, &to, &r.amount);
                    }
                }
                Self::get_positions(env, from)
            }
        }
    }

    fn setup(env: &Env) -> (Address, Address, CreditPoolClient<'_>, Address) {
        let admin = Address::generate(env);
        let t = env.register(test_token::TestToken, (&admin, String::from_str(env, "USD Coin"), String::from_str(env, "USDC"), 1_000_0000000i128));
        let p = env.register(CreditPool, (&admin, &t));
        let b = env.register(mock_blend::MockBlend, (&t,));
        (admin, t, CreditPoolClient::new(env, &p), b)
    }

    #[test]
    fn idle_dollars_earn_in_blend_and_come_back_for_payments() {
        let env = Env::default();
        env.mock_all_auths();
        let (admin, t, pool, b) = setup(&env);
        let tk = test_token::TestTokenClient::new(&env, &t);
        tk.mint(&admin, &1_000);
        pool.deposit(&admin, &1_000);
        pool.set_strategy(&b);
        pool.invest(&800);
        assert_eq!(tk.balance(&pool.address), 200);
        assert_eq!(tk.balance(&b), 800);
        assert_eq!(pool.invested(), 799); // b-token rounding favours Blend, as in the real pool
        assert_eq!(pool.total_assets(), 999);

        // A payment bigger than the liquid cash pulls the shortfall back from Blend.
        let libreta = Address::generate(&env);
        let shop = Address::generate(&env);
        pool.set_borrower(&libreta);
        pool.borrow(&shop, &300, &2);
        assert_eq!(tk.balance(&shop), 300);
        assert_eq!(pool.invested(), 699);
        assert_eq!(tk.balance(&pool.address), 0);
        assert_eq!(pool.outstanding(), 302);

        // Blend could not cover more than what was supplied: the payment fails cleanly.
        assert!(pool.try_borrow(&shop, &5_000, &0).is_err());
    }

    #[test]
    fn only_admin_moves_money_into_blend() {
        let env = Env::default();
        env.mock_all_auths();
        let (admin, t, pool, b) = setup(&env);
        test_token::TestTokenClient::new(&env, &t).mint(&admin, &1_000);
        pool.deposit(&admin, &1_000);
        pool.set_strategy(&b);
        env.set_auths(&[]);
        assert!(pool.try_invest(&500).is_err());
        assert!(pool.try_set_strategy(&Address::generate(&env)).is_err());
    }

    #[test]
    fn at_most_80_percent_goes_to_blend() {
        let env = Env::default();
        env.mock_all_auths();
        let (admin, t, pool, b) = setup(&env);
        test_token::TestTokenClient::new(&env, &t).mint(&admin, &1_000);
        pool.deposit(&admin, &1_000);
        pool.set_strategy(&b);
        assert_eq!(pool.try_invest(&801).err(), Some(Ok(PoolError::InvestCap.into())));
        pool.invest(&800);
    }

    #[test]
    fn pause_stops_new_credit_but_never_blocks_exits() {
        let env = Env::default();
        env.mock_all_auths();
        let (admin, t, pool, _) = setup(&env);
        test_token::TestTokenClient::new(&env, &t).mint(&admin, &1_000);
        pool.deposit(&admin, &1_000);
        let libreta = Address::generate(&env);
        pool.set_borrower(&libreta);
        pool.set_paused(&true);
        assert_eq!(pool.try_borrow(&Address::generate(&env), &10, &0).err(), Some(Ok(PoolError::Paused.into())));
        assert!(pool.try_deposit(&admin, &1).is_err());
        pool.withdraw(&admin, &500); // savers can always leave
        env.set_auths(&[]);
        assert!(pool.try_set_paused(&false).is_err()); // only the admin
    }

    #[test]
    fn a_broken_blend_does_not_brick_the_pool() {
        let env = Env::default();
        env.mock_all_auths();
        let (admin, t, pool, _) = setup(&env);
        test_token::TestTokenClient::new(&env, &t).mint(&admin, &1_000);
        pool.deposit(&admin, &1_000);
        // Point the strategy at something that is not a Blend pool (a frozen/removed pool).
        pool.set_strategy(&t);
        assert_eq!(pool.invested(), 0);
        assert_eq!(pool.total_assets(), 1_000);
        let libreta = Address::generate(&env);
        pool.set_borrower(&libreta);
        pool.borrow(&Address::generate(&env), &100, &0); // payments keep working
        pool.withdraw(&admin, &500); // and so do withdrawals
    }

    #[test]
    fn benchmark_reads_the_etherfuse_feed() {
        let env = Env::default();
        env.mock_all_auths();
        let (_, _, pool, _) = setup(&env);
        assert!(pool.try_benchmark(&symbol_short!("CETES")).is_err());
        let relayer = Address::generate(&env);
        let f = env.register(yield_feed::YieldFeed, (&relayer, &relayer));
        yield_feed::YieldFeedClient::new(&env, &f).set_rate(&symbol_short!("CETES"), &534);
        pool.set_feed(&f);
        assert_eq!(pool.benchmark(&symbol_short!("CETES")).0, 534);
    }
}
