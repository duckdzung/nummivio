CREATE TABLE budgets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,category_id uuid NOT NULL REFERENCES categories,month date NOT NULL,amount bigint NOT NULL CHECK(amount>0),UNIQUE(user_id,category_id,month));
CREATE TABLE goals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,name text NOT NULL,target_amount bigint NOT NULL CHECK(target_amount>0),target_date date NOT NULL,icon text NOT NULL);
CREATE TABLE contributions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),goal_id uuid NOT NULL REFERENCES goals ON DELETE CASCADE,amount bigint NOT NULL CHECK(amount>0),date date NOT NULL);
CREATE TABLE recurring(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, template jsonb NOT NULL,frequency text NOT NULL CHECK(frequency IN ('WEEKLY','MONTHLY','YEARLY')),next_date date NOT NULL,active boolean NOT NULL);
ALTER TABLE recurring ADD COLUMN anchor_day smallint NOT NULL CHECK(anchor_day BETWEEN 1 AND 31);
CREATE INDEX recurring_due ON recurring(next_date) WHERE active;
