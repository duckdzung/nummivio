-- Additive migration: every existing budget retains its ID, amount, month and original category.
-- category_id is retained as a nullable legacy singleton projection; the join set is authoritative.
ALTER TABLE budgets ALTER COLUMN category_id DROP NOT NULL;
ALTER TABLE budgets ADD CONSTRAINT budgets_owner_month_identity UNIQUE (id,user_id,month);
CREATE TABLE budget_categories (
    budget_id uuid NOT NULL,
    user_id uuid NOT NULL,
    month date NOT NULL,
    category_id uuid NOT NULL,
    PRIMARY KEY (budget_id,category_id),
    FOREIGN KEY (budget_id,user_id,month) REFERENCES budgets(id,user_id,month) ON DELETE CASCADE,
    -- Delay this check until all cascades finish when an owner account is deleted.
    FOREIGN KEY (user_id,category_id) REFERENCES categories(user_id,id) DEFERRABLE INITIALLY DEFERRED,
    UNIQUE (user_id,month,category_id)
);
CREATE INDEX budget_categories_category ON budget_categories(user_id,category_id);
INSERT INTO budget_categories (budget_id,user_id,month,category_id)
    SELECT id,user_id,month,category_id FROM budgets;
