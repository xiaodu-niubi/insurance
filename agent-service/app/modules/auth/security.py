"""与已有注册记录兼容的密码散列；数据库只保存会话令牌摘要。"""

import hashlib
import hmac
import secrets

COOKIE = "insurance_business_session"
COOKIE_PATH = "/api"
LEGACY_COOKIE_PATH = "/api/business"
SESSION_DAYS = 7


def password_hash(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 310000).hex()
    return f"pbkdf2_sha256$310000${salt}${digest}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt, _ = encoded.split("$")
        if algorithm != "pbkdf2_sha256" or iterations != "310000":
            return False
        return hmac.compare_digest(encoded, password_hash(password, salt))
    except (AttributeError, TypeError, ValueError):
        return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


DUMMY_PASSWORD_HASH = password_hash("nonexistent-account")
