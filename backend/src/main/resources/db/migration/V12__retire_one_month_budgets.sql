-- One-month budgets retire: each legacy row becomes a plan whose single
-- only-month term preserves the original month, limit, identity and scope.
INSERT INTO budget_plans(id,user_id)
SELECT b.id,b.user_id FROM budgets b;

-- An unnamed singleton budget keeps its category's identity; shared or
-- unnamed ones get the plain defaults.
INSERT INTO budget_plan_terms(id,user_id,plan_id,month,only_month,active,amount,name,icon)
SELECT b.id,b.user_id,b.id,b.month,true,true,b.amount,
  coalesce(b.name,
    (SELECT c.name FROM budget_categories bc JOIN categories c ON c.id=bc.category_id
     WHERE bc.budget_id=b.id GROUP BY c.id HAVING count(*)=1),
    'Ngân sách'),
  coalesce(b.icon,
    (SELECT c.icon FROM budget_categories bc JOIN categories c ON c.id=bc.category_id
     WHERE bc.budget_id=b.id GROUP BY c.id HAVING count(*)=1),
    'budget')
FROM budgets b;

INSERT INTO budget_plan_categories(term_id,user_id,category_id)
SELECT bc.budget_id,bc.user_id,bc.category_id FROM budget_categories bc;

DROP TABLE budget_categories;
DROP TABLE budgets;
