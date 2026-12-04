"""Add traditional business tables to the existing PostgreSQL database.

Dry-run is the default. No DROP, TRUNCATE, original record replacement or
password reset is performed. SQLite is opened read-only and retained.
"""

import argparse
import hashlib
import json
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.core.config import settings

FRAGMENTS = ("accounts.sql", "commerce.sql", "claims.sql")
ORIGINAL_TABLES = ("users", "products", "premium_quotes", "orders", "policies", "claims")
VERSION = "001_traditional_business_postgres"


def migration_sql():
    return "\n".join((ROOT / "migrations" / "fragments" / name).read_text(encoding="utf-8") for name in FRAGMENTS)


def apply_additional_migrations(conn):
    """后续版本独立校验，保持已经应用的 001 校验和不变。"""
    for path in sorted((ROOT / "migrations" / "versions").glob("*.sql")):
        statements = path.read_text(encoding="utf-8")
        digest = hashlib.sha256(statements.encode()).hexdigest()
        previous = conn.execute("SELECT checksum FROM business_migrations WHERE version=%s", (path.stem,)).fetchone()
        if previous and previous["checksum"] != digest:
            raise RuntimeError(f"Applied migration {path.stem} checksum changed")
        if not previous:
            conn.execute(statements, prepare=False)
            conn.execute("INSERT INTO business_migrations(version,checksum) VALUES (%s,%s)", (path.stem, digest))


def read_source(path: Path, excluded: set[str]):
    if not path.is_file():
        return {"users": [], "sessions": [], "excluded": [], "source_exists": False}
    with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True) as source:
        source.row_factory = sqlite3.Row
        users = [dict(row) for row in source.execute("SELECT * FROM users ORDER BY id")]
        omitted = [u["username"] for u in users if u["username"] in excluded]
        users = [u for u in users if u["username"] not in excluded]
        sessions = []
        for user in users:
            # This migration deliberately fails rather than silently abandoning
            # any customer's transactions. The verified xiaodu account has none.
            linked = {table: source.execute(f"SELECT count(*) FROM {table} WHERE user_id=?", (user["id"],)).fetchone()[0]
                      for table in ("members", "favorites", "quotes", "orders", "policies", "claims")}
            if any(linked.values()):
                raise RuntimeError(f"{user['username']} has linked business records: {linked}. Extend the transaction migration before applying.")
            sessions.extend(dict(row) for row in source.execute("SELECT * FROM sessions WHERE user_id=?", (user["id"],)))
        return {"users": users, "sessions": sessions, "excluded": omitted, "source_exists": True}


def inspect_target(conn, source):
    actions = []
    for user in source["users"]:
        found = conn.execute(
            "SELECT id,username,email,password_hash FROM users WHERE username=%s OR lower(email)=lower(%s)",
            (user["username"], user["email"]),
        ).fetchall()
        if found and (len(found) != 1 or any(found[0][k] != user[k] for k in ("username", "email", "password_hash"))):
            raise RuntimeError(f"Account conflict for {user['username']}; existing credentials will not be overwritten.")
        actions.append({"username": user["username"], "action": "already_present" if found else "insert"})
    definitions = [(VERSION, migration_sql())] + [(path.stem, path.read_text(encoding="utf-8"))
        for path in sorted((ROOT / "migrations" / "versions").glob("*.sql"))]
    exists = conn.execute("SELECT to_regclass('business_migrations') AS name").fetchone()["name"]
    applied = {row["version"]: row["checksum"] for row in conn.execute("SELECT version,checksum FROM business_migrations")} if exists else {}
    for version, statements in definitions:
        if version in applied and applied[version] != hashlib.sha256(statements.encode()).hexdigest():
            raise RuntimeError(f"Applied migration {version} checksum changed; use a new version")
    return {
        "database": conn.execute("SELECT current_database() AS name").fetchone()["name"],
        "schema": conn.execute("SELECT current_schema() AS name").fetchone()["name"],
        "migration": VERSION,
        "users": actions,
        "excluded_users": source["excluded"],
        "source_exists": source["source_exists"],
        "sessions_to_preserve": len(source["sessions"]),
        "pending_migrations": [version for version, _ in definitions if version not in applied],
    }


def backup(conn, source_path: Path):
    destination = ROOT / ".backups" / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    destination.mkdir(parents=True)
    records = {}
    for table in ORIGINAL_TABLES:
        records[table] = [row["data"] for row in conn.execute(
            sql.SQL("SELECT to_jsonb(t) AS data FROM {} t").format(sql.Identifier(table))
        )]
    (destination / "postgres-before.json").write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
    columns = conn.execute("SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema=current_schema() ORDER BY table_name,ordinal_position").fetchall()
    (destination / "columns-before.json").write_text(json.dumps(columns, ensure_ascii=False, indent=2), encoding="utf-8")
    if source_path.is_file():
        with sqlite3.connect(source_path.resolve().as_uri() + "?mode=ro", uri=True) as original:
            with sqlite3.connect(destination / "business-before.db") as snapshot:
                original.backup(snapshot)
    return str(destination)


def apply_migration(conn, source):
    """Caller owns transaction and search_path; also used by isolated-schema tests."""
    conn.execute("SELECT pg_advisory_xact_lock(1937951275)")
    inspect_target(conn, source)
    statements = migration_sql()
    digest = hashlib.sha256(statements.encode()).hexdigest()
    conn.execute("CREATE TABLE IF NOT EXISTS business_migrations (version VARCHAR(100) PRIMARY KEY, checksum VARCHAR(64) NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)")
    previous = conn.execute("SELECT checksum FROM business_migrations WHERE version=%s", (VERSION,)).fetchone()
    if previous and previous["checksum"] != digest:
        raise RuntimeError("Applied migration checksum changed; create a new migration instead.")
    if not previous:
        conn.execute(statements)
        conn.execute("INSERT INTO business_migrations(version,checksum) VALUES (%s,%s)", (VERSION, digest))
    apply_additional_migrations(conn)
    id_map = {}
    newly_imported = set()
    for user in source["users"]:
        existing = conn.execute("SELECT id FROM users WHERE username=%s", (user["username"],)).fetchone()
        if existing:
            new_id = existing["id"]
        else:
            new_id = conn.execute(
                "INSERT INTO users(username,email,password_hash,display_name,status,created_at,updated_at) VALUES (%s,%s,%s,%s,'active',%s,%s) RETURNING id",
                (user["username"], user["email"], user["password_hash"], user["display_name"], user["created_at"], user["created_at"]),
            ).fetchone()["id"]
            newly_imported.add(user["id"])
        id_map[user["id"]] = new_id
    for session in source["sessions"]:
        # Never restore a revoked legacy session on a later migration rerun.
        if session["user_id"] not in newly_imported:
            continue
        mapped = id_map[session["user_id"]]
        existing = conn.execute("SELECT user_id FROM business_sessions WHERE token_hash=%s", (session["token_hash"],)).fetchone()
        if existing and existing["user_id"] != mapped:
            raise RuntimeError("Session ownership conflict; migration aborted.")
        conn.execute("INSERT INTO business_sessions(token_hash,user_id,expires_at) VALUES (%s,%s,%s) ON CONFLICT(token_hash) DO NOTHING",
                     (session["token_hash"], mapped, session["expires_at"]))
    return [{"username": u["username"], "postgres_id": id_map[u["id"]]} for u in source["users"]]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Apply the reviewed additive migration in one transaction")
    parser.add_argument("--sqlite", type=Path, default=ROOT.parent / "business-service/data/business.db")
    parser.add_argument("--skip-user", action="append", default=[], help="Explicitly exclude a known synthetic test account")
    args = parser.parse_args()
    source = read_source(args.sqlite, set(args.skip_user))
    migration_sql()  # Ensure all reviewed fragments exist before opening the database.
    with psycopg.connect(host=settings.db.host, port=settings.db.port, dbname=settings.db.name,
                         user=settings.db.user, password=settings.db.password, connect_timeout=10, row_factory=dict_row) as conn:
        if not args.apply:
            conn.execute("SET TRANSACTION READ ONLY")
        conn.execute("SET LOCAL search_path TO public")
        conn.execute("SET LOCAL lock_timeout TO '10s'")
        plan = inspect_target(conn, source)
        if args.apply:
            plan["backup"] = backup(conn, args.sqlite)
            plan["migrated_users"] = apply_migration(conn, source)
        plan["mode"] = "applied" if args.apply else "dry-run"
    print(json.dumps(plan, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
