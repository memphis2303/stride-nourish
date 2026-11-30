CREATE TABLE accounts (user_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE members (owner_id TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY (owner_id,id));
--> statement-breakpoint
CREATE TABLE shares (token TEXT PRIMARY KEY, owner_id TEXT NOT NULL, member_id TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL, sections TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE INDEX shares_owner_idx ON shares(owner_id);
