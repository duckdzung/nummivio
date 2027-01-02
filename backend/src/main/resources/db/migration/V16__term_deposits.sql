-- Legacy wallets have no reliable original principal. Preserve balances and history.
update wallets set type='OTHER',bank_name=null,rate_bps=null,term_months=null,
    start_date=null,maturity_date=null where type='SAVINGS';

alter table wallets
    add column principal bigint check (principal between 1 and 9000000000000000),
    add column open_request_id uuid,
    add column close_request_id uuid,
    add column closed_date date,
    add column actual_interest bigint check (actual_interest between 0 and 9000000000000000),
    add unique(user_id,open_request_id),
    add unique(user_id,close_request_id),
    add constraint savings_term check (type <> 'SAVINGS' or (
        principal is not null and open_request_id is not null and opening_balance in (0,principal)
        and bank_name is not null and rate_bps is not null and term_months is not null
        and start_date is not null and maturity_date is not null and maturity_date > start_date
        and archived=(closed_date is not null) and archived=(close_request_id is not null)
        and archived=(actual_interest is not null) and closed_date >= start_date));

-- Payout income can land in an ordinary wallet; keep it tied to the settled term.
alter table transactions add column interest_for uuid,
    add foreign key(user_id,interest_for) references wallets(user_id,id),
    add unique(user_id,interest_for),
    add check(interest_for is null or type='INCOME');
