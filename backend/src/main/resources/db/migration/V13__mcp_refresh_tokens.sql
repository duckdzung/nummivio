create unique index oauth2_refresh_token on oauth2_authorization(refresh_token_value);

-- Keep only the digest of each consumed token so reuse can revoke its connection.
create table mcp_used_refresh_tokens (
    token_digest bytea primary key,
    authorization_id varchar(100) not null references oauth2_authorization(id) on delete cascade
);
create index mcp_used_refresh_tokens_authorization on mcp_used_refresh_tokens(authorization_id);
