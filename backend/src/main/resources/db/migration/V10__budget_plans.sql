-- A plan is one stable identity. Terms take effect from a month, or override
-- precisely one month. Empty/future periods never create rows.
CREATE TABLE budget_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  UNIQUE (id,user_id)
);
CREATE TABLE budget_plan_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  plan_id uuid NOT NULL,
  month date NOT NULL CHECK (extract(day from month)=1),
  only_month boolean NOT NULL,
  active boolean NOT NULL,
  amount bigint NOT NULL CHECK(amount>0 AND amount<=9000000000000000),
  name varchar(128) NOT NULL CHECK(name ~ '[^[:space:]]'),
  icon varchar(64) NOT NULL CHECK(icon ~ '[^[:space:]]'),
  UNIQUE (plan_id,month,only_month),
  UNIQUE (id,user_id),
  FOREIGN KEY (plan_id,user_id) REFERENCES budget_plans(id,user_id) ON DELETE CASCADE
);
CREATE INDEX budget_plan_terms_owner ON budget_plan_terms(user_id,plan_id,month);
CREATE TABLE budget_plan_categories (
  term_id uuid NOT NULL,
  user_id uuid NOT NULL,
  category_id uuid NOT NULL,
  PRIMARY KEY (term_id,category_id),
  FOREIGN KEY (term_id,user_id) REFERENCES budget_plan_terms(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id,category_id) REFERENCES categories(user_id,id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX budget_plan_categories_owner ON budget_plan_categories(user_id,category_id);
