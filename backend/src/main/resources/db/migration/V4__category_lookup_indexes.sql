-- No existing category, transaction, budget or recurring template is rewritten.
CREATE INDEX categories_by_parent ON categories(user_id,parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX expenses_by_category_date ON transactions(user_id,category_id,date) WHERE type='EXPENSE';
CREATE INDEX active_recurring_category ON recurring(user_id,(template->>'categoryId')) WHERE active;
