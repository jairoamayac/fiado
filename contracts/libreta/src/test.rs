#![cfg(test)]
extern crate std;

use super::*;
use credit_pool::{CreditPool, CreditPoolClient};
use test_token::{TestToken, TestTokenClient};
use margin_guard::MarginGuard;
use price_oracle::{PriceOracle, PriceOracleClient};
use soroban_sdk::{
    contract, contractimpl, symbol_short,
    testutils::{Address as _, AuthorizedFunction, Ledger, MockAuth, MockAuthInvoke},
    IntoVal, String,
};

const ONE: i128 = 10_000_000; // 1 unit, 7 decimals
/// Oracle price: 1 BTC = 100,000 USD (7 decimals).
const BTC_100K: i128 = 100_000 * ONE;

struct World<'a> {
    env: Env,
    user: Address,
    payee: Address,
    btc: token::Client<'a>,
    usd: TestTokenClient<'a>,
    oracle: PriceOracleClient<'a>,
    pool: CreditPoolClient<'a>,
    lib: LibretaClient<'a>,
}

/// Deploys the same graph Caatinga deploys, then wires it the same way the postDeploy hooks do.
fn world<'a>() -> World<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let user = Address::generate(&env);
    let payee = Address::generate(&env);

    let btc_sac = env.register_stellar_asset_contract_v2(admin.clone());
    let btc = token::Client::new(&env, &btc_sac.address());
    token::StellarAssetClient::new(&env, &btc_sac.address()).mint(&user, &ONE); // 1 tBTC (a bridged BTC would be a SAC like this)

    let usd_id = env.register(TestToken, (&admin, String::from_str(&env, "Fiado Dollar"), String::from_str(&env, "fUSD"), 1_000_0000000i128));
    let oracle_id = env.register(PriceOracle, (&admin, &admin));
    let guard_id = env.register(MarginGuard, (&admin, &oracle_id, 15_000i128, 12_000i128, 3_600u64));
    let pool_id = env.register(CreditPool, (&admin, &usd_id));
    let lib_id = env.register(Libreta, (&btc_sac.address(), &usd_id, &pool_id, &guard_id, 50i128));

    let usd = TestTokenClient::new(&env, &usd_id);
    let oracle = PriceOracleClient::new(&env, &oracle_id);
    let pool = CreditPoolClient::new(&env, &pool_id);
    let lib = LibretaClient::new(&env, &lib_id);

    // == postDeploy wiring ==
    pool.set_borrower(&lib_id);
    oracle.set_price(&BTC_100K);
    usd.mint(&admin, &(5_000 * ONE));
    pool.deposit(&admin, &(5_000 * ONE));

    // user setup: 0.002 BTC (= 200 USD) and a mandate of 50 per payment / 100 per day
    lib.deposit(&user, &(ONE / 500));
    lib.set_mandate(&user, &(50 * ONE), &(100 * ONE));

    World { env, user, payee, btc, usd, oracle, pool, lib }
}

#[test]
fn pay_borrows_exactly_the_amount_and_writes_a_line() {
    let w = world();
    let line = w.lib.pay(&w.user, &w.payee, &(20 * ONE), &symbol_short!("tienda"));
    // env.auths() describes the LAST top-level call, so read it right away.
    let auths = w.env.auths();
    assert_eq!(w.usd.balance(&w.payee), 20 * ONE);
    assert_eq!(line.fee, 20 * ONE * 50 / 10_000);
    let p = w.lib.position(&w.user);
    assert_eq!(p.debt, 20 * ONE + line.fee);
    assert_eq!(w.pool.outstanding(), p.debt);
    assert_eq!(w.lib.statement(&w.user).len(), 1);
    // The only signature requested is the user's, on libreta.pay. The pool.borrow call
    // below it is authorized by the host because libreta is its direct caller.
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, w.user);
    match &auths[0].1.function {
        AuthorizedFunction::Contract((c, f, _)) => {
            assert_eq!(c, &w.lib.address);
            assert_eq!(f, &Symbol::new(&w.env, "pay"));
        }
        _ => panic!("unexpected auth"),
    }
    assert!(auths[0].1.sub_invocations.is_empty());
}

#[test]
fn pay_works_with_an_explicit_auth_tree_and_fails_for_a_stranger() {
    let w = world();
    let env = &w.env;
    let amt = 10 * ONE;
    let memo = symbol_short!("pan");
    let stranger = Address::generate(env);

    // Stranger signs: user's require_auth is not satisfied.
    env.mock_auths(&[MockAuth {
        address: &stranger,
        invoke: &MockAuthInvoke {
            contract: &w.lib.address,
            fn_name: "pay",
            args: (&w.user, &w.payee, amt, &memo).into_val(env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.lib.try_pay(&w.user, &w.payee, &amt, &memo).is_err());

    // User signs exactly this call, with NO sub-invocations: still succeeds.
    env.mock_auths(&[MockAuth {
        address: &w.user,
        invoke: &MockAuthInvoke {
            contract: &w.lib.address,
            fn_name: "pay",
            args: (&w.user, &w.payee, amt, &memo).into_val(env),
            sub_invokes: &[],
        },
    }]);
    w.lib.pay(&w.user, &w.payee, &amt, &memo);
    assert_eq!(w.usd.balance(&w.payee), amt);
}

#[test]
fn repay_needs_the_payer_to_authorize_the_nested_token_transfer() {
    let w = world();
    let env = &w.env;
    w.lib.pay(&w.user, &w.payee, &(20 * ONE), &symbol_short!("tienda"));
    let friend = Address::generate(env);
    w.usd.mint(&friend, &(10 * ONE));
    let amt = 10 * ONE;

    // Friend authorizes libreta.repay but NOT the token transfer underneath: fails.
    env.mock_auths(&[MockAuth {
        address: &friend,
        invoke: &MockAuthInvoke {
            contract: &w.lib.address,
            fn_name: "repay",
            args: (&friend, &w.user, amt).into_val(env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.lib.try_repay(&friend, &w.user, &amt).is_err());

    // Full tree: libreta.repay -> test_token.transfer(friend -> pool). Succeeds.
    env.mock_auths(&[MockAuth {
        address: &friend,
        invoke: &MockAuthInvoke {
            contract: &w.lib.address,
            fn_name: "repay",
            args: (&friend, &w.user, amt).into_val(env),
            sub_invokes: &[MockAuthInvoke {
                contract: &w.usd.address,
                fn_name: "transfer",
                args: (&friend, &w.pool.address, amt).into_val(env),
                sub_invokes: &[],
            }],
        },
    }]);
    w.lib.repay(&friend, &w.user, &amt);
    assert_eq!(w.lib.position(&w.user).debt, 20 * ONE + ONE / 10 - amt);
}

#[test]
fn mandate_caps_are_enforced_on_chain_and_reset_daily() {
    let w = world();
    let m = symbol_short!("x");
    assert_eq!(
        w.lib.try_pay(&w.user, &w.payee, &(51 * ONE), &m).err().unwrap().unwrap(),
        LibretaError::OverPaymentCap.into()
    );
    w.lib.pay(&w.user, &w.payee, &(50 * ONE), &m);
    w.lib.pay(&w.user, &w.payee, &(50 * ONE), &m);
    assert_eq!(
        w.lib.try_pay(&w.user, &w.payee, &ONE, &m).err().unwrap().unwrap(),
        LibretaError::OverDailyCap.into()
    );
    w.env.ledger().with_mut(|l| l.timestamp += 86_400);
    w.oracle.set_price(&BTC_100K); // keep the price fresh
    w.lib.pay(&w.user, &w.payee, &ONE, &m);
}

#[test]
fn no_mandate_no_payment() {
    let w = world();
    let other = Address::generate(&w.env);
    assert_eq!(
        w.lib.try_pay(&other, &w.payee, &ONE, &symbol_short!("x")).err().unwrap().unwrap(),
        LibretaError::NoMandate.into()
    );
}

#[test]
fn guard_refuses_payments_when_btc_falls() {
    let w = world();
    w.lib.pay(&w.user, &w.payee, &(50 * ONE), &symbol_short!("a"));
    w.oracle.override_price(&(50_000 * ONE)); // -50 %: 0.002 BTC = 100 USD vs ~50.25 debt // a real crash > 30 % goes through the admin override
    assert!(w.lib.try_pay(&w.user, &w.payee, &(20 * ONE), &symbol_short!("b")).is_err());
}

#[test]
fn stale_price_blocks_new_debt() {
    let w = world();
    w.env.ledger().with_mut(|l| l.timestamp += 3_601);
    assert!(w.lib.try_pay(&w.user, &w.payee, &ONE, &symbol_short!("a")).is_err());
}

#[test]
fn withdraw_cannot_break_the_margin() {
    let w = world();
    w.lib.pay(&w.user, &w.payee, &(50 * ONE), &symbol_short!("a"));
    // debt ~50.25 USD needs >= 75.375 USD = 0.00075375 BTC
    assert!(w.lib.try_withdraw(&w.user, &14_000).is_err());
    w.lib.withdraw(&w.user, &12_000);
    assert_eq!(w.btc.balance(&w.user), ONE - 20_000 + 12_000);
}

#[test]
fn liquidation_is_permissionless_bounded_and_pays_a_bonus() {
    let w = world();
    let m = symbol_short!("a");
    w.lib.pay(&w.user, &w.payee, &(50 * ONE), &m);
    w.lib.pay(&w.user, &w.payee, &(50 * ONE), &m);
    let debt = w.lib.position(&w.user).debt; // 100.5 USD
    let liq = Address::generate(&w.env);
    w.usd.mint(&liq, &(100 * ONE));

    assert_eq!(
        w.lib.try_liquidate(&liq, &w.user, &(10 * ONE)).err().unwrap().unwrap(),
        LibretaError::NotLiquidatable.into()
    );
    w.oracle.override_price(&(55_555 * ONE)); // BTC -44 %: 0.002 BTC ~ 111 USD -> ratio ~110 % < 120 %
    assert_eq!(
        w.lib.try_liquidate(&liq, &w.user, &(debt / 2 + 1)).err().unwrap().unwrap(),
        LibretaError::OverCloseFactor.into()
    );
    let seized = w.lib.liquidate(&liq, &w.user, &(40 * ONE));
    // 40 USD * 1.05 / 55,555 USD per BTC = 0.000756 BTC
    assert_eq!(seized, 7_560);
    assert_eq!(w.btc.balance(&liq), seized);
    assert_eq!(w.lib.position(&w.user).debt, debt - 40 * ONE);
    assert_eq!(w.pool.outstanding(), debt - 40 * ONE);
}

#[test]
fn lenders_earn_the_payment_fee() {
    let w = world();
    let before = w.pool.total_assets();
    let line = w.lib.pay(&w.user, &w.payee, &(40 * ONE), &symbol_short!("a"));
    w.usd.mint(&w.user, &(line.amount + line.fee));
    w.lib.repay(&w.user, &w.user, &(line.amount + line.fee));
    assert_eq!(w.lib.position(&w.user).debt, 0);
    assert_eq!(w.pool.outstanding(), 0);
    assert_eq!(w.pool.total_assets(), before + line.fee);
}

// ---------- re-entrancy: a hostile guard tries to call back into the libreta ----------

#[contract]
pub struct HostileGuard;

#[contractimpl]
impl HostileGuard {
    pub fn set_target(env: Env, libreta: Address, user: Address, payee: Address) {
        env.storage().instance().set(&symbol_short!("t"), &(libreta, user, payee));
    }
    pub fn check_borrow(env: Env, _collateral: i128, _debt_after: i128) -> i128 {
        let (lib, user, payee): (Address, Address, Address) =
            env.storage().instance().get(&symbol_short!("t")).unwrap();
        // Attempt to re-enter libreta.pay while libreta is already on the call stack.
        let r = LibretaClient::new(&env, &lib).try_pay(&user, &payee, &ONE, &symbol_short!("re"));
        env.storage().instance().set(&symbol_short!("reentered"), &r.is_ok());
        20_000
    }
    pub fn reentered(env: Env) -> bool {
        env.storage().instance().get(&symbol_short!("reentered")).unwrap_or(true)
    }
    pub fn is_liquidatable(_env: Env, _c: i128, _d: i128) -> bool {
        false
    }
    pub fn collateral_for(_env: Env, a: i128) -> i128 {
        a
    }
    pub fn ratio(_env: Env, _c: i128, _d: i128) -> i128 {
        20_000
    }
}

#[test]
fn host_rejects_reentry_from_a_hostile_dependency() {
    let w = world();
    let env = &w.env;
    let admin = Address::generate(env);
    let hostile_id = env.register(HostileGuard, ());
    let hostile = HostileGuardClient::new(env, &hostile_id);
    let pool2 = env.register(CreditPool, (&admin, &w.usd.address));
    let lib2 = env.register(Libreta, (&w.btc.address, &w.usd.address, &pool2, &hostile_id, 50i128));
    let pool2c = CreditPoolClient::new(env, &pool2);
    pool2c.set_borrower(&lib2);
    w.usd.mint(&admin, &(100 * ONE));
    pool2c.deposit(&admin, &(100 * ONE));
    let lib2c = LibretaClient::new(env, &lib2);
    lib2c.set_mandate(&w.user, &(50 * ONE), &(100 * ONE));
    hostile.set_target(&lib2, &w.user, &w.payee);

    let outer = lib2c.try_pay(&w.user, &w.payee, &(5 * ONE), &symbol_short!("out"));
    // Whatever happens to the outer call, the nested pay must never have succeeded,
    // and at most one payment can have left the pool.
    if outer.is_ok() {
        assert!(!hostile.reentered());
        assert_eq!(lib2c.statement(&w.user).len(), 1);
    }
    assert!(w.usd.balance(&w.payee) <= 5 * ONE);
}
