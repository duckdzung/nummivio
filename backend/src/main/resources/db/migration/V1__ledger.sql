create table users (
    id uuid primary key,
    email text unique not null,
    password_hash text not null,
    display_name text not null,
    currency text default 'VND',
    locale text default 'vi',
    timezone text default 'Asia/Ho_Chi_Minh',
    created_at timestamptz default now()
);

create table refresh_tokens (
    token_hash text primary key,
    user_id uuid not null references users on delete cascade,
    expires_at timestamptz not null
);

create table wallets (
    id uuid primary key,
    user_id uuid not null references users on delete cascade,
    name text not null,
    type text not null check(type in ('CASH','BANK','E_WALLET','SAVINGS','OTHER')),
    opening_balance bigint not null,
    icon text,
    archived boolean not null default false,
    created_at timestamptz default now(),
    unique(user_id,id)
);

create table categories (
    id uuid primary key,
    user_id uuid not null references users on delete cascade,
    name text not null,
    type text not null check(type in ('INCOME','EXPENSE')),
    icon text,
    parent_id uuid,
    archived boolean not null default false,
    unique(user_id,id),
    foreign key(user_id,parent_id) references categories(user_id,id)
);

create table tags (
    id uuid primary key,
    user_id uuid not null references users on delete cascade,
    name text not null,
    unique(user_id,name),
    unique(user_id,id)
);

create table transactions (
    id uuid primary key,
    user_id uuid not null references users on delete cascade,
    type text not null check(type in ('INCOME','EXPENSE','TRANSFER','ADJUSTMENT')),
    amount bigint not null check(amount between -9000000000000000 and 9000000000000000 and amount<>0 and (type='ADJUSTMENT' or amount>0)),
    wallet_id uuid not null,
    to_wallet_id uuid,
    category_id uuid,
    date date not null,
    note text,
    client_request_id uuid,
    created_at timestamptz default now(),
    unique(user_id,client_request_id),
    unique(user_id,id),
    foreign key(user_id,wallet_id) references wallets(user_id,id),
    foreign key(user_id,to_wallet_id) references wallets(user_id,id),
    foreign key(user_id,category_id) references categories(user_id,id),
    check((type='TRANSFER')=(to_wallet_id is not null)),
    check(wallet_id<>to_wallet_id),
    check((type in ('INCOME','EXPENSE'))=(category_id is not null))
);

create index transactions_date on transactions(user_id,date desc);

create table transaction_tags (
    transaction_id uuid references transactions on delete cascade,
    tag_id uuid references tags on delete cascade,
    primary key(transaction_id,tag_id)
);

create index transactions_wallet on transactions(user_id,wallet_id);
create index transactions_destination on transactions(user_id,to_wallet_id) where to_wallet_id is not null;
