alter table transactions add column sort_order integer check (sort_order > 0);
