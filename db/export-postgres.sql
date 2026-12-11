SELECT json_build_object(
  'accounts', COALESCE((SELECT json_agg(a) FROM accounts AS a), '[]'::json),
  'credentials', COALESCE((SELECT json_agg(c) FROM credentials AS c), '[]'::json),
  'rules', COALESCE((SELECT json_agg(r) FROM rules AS r), '[]'::json),
  'messages', COALESCE((SELECT json_agg(m) FROM messages AS m), '[]'::json),
  'activity_logs', COALESCE((SELECT json_agg(l) FROM activity_logs AS l), '[]'::json),
  'settings', COALESCE((SELECT json_agg(s) FROM settings AS s), '[]'::json),
  'email_groups', COALESCE((SELECT json_agg(g) FROM email_groups AS g), '[]'::json)
);
