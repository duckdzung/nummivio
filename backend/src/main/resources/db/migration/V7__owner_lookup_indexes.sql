-- Additive. These lookups and cascades scanned whole tables shared by all accounts.
CREATE INDEX refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX goals_user ON goals(user_id);
CREATE INDEX contributions_goal ON contributions(goal_id);
CREATE INDEX recurring_user ON recurring(user_id);
CREATE INDEX transaction_tags_tag ON transaction_tags(tag_id);
