-- Personal presentation is independent from spending scope. Null is reserved for
-- legacy clients and v1 backups that never supplied a budget name or icon.
alter table budgets
  add column name varchar(128),
  add column icon varchar(64),
  add constraint budget_name_not_blank check (name is null or name ~ '[^[:space:]]'),
  add constraint budget_icon_not_blank check (icon is null or icon ~ '[^[:space:]]');
