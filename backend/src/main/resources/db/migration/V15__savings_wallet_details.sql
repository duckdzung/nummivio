-- Savings deposit book details, recorded on SAVINGS wallets. All nullable: plain wallets stay unchanged.
alter table wallets
    add column bank_name text,
    add column rate_bps integer check(rate_bps between 0 and 2000),
    add column term_months integer check(term_months between 1 and 120),
    add column start_date date,
    add column maturity_date date;
