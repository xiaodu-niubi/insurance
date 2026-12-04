"""Shared helpers for the traditional insurance modules."""

import re
import secrets
from collections.abc import Mapping
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict

CHINA = timezone(timedelta(hours=8))


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def now() -> datetime:
    return datetime.now(timezone.utc)


def today() -> date:
    return datetime.now(CHINA).date()


def identifier(prefix: str) -> str:
    return prefix + datetime.now(CHINA).strftime("%Y%m%d") + secrets.token_hex(5).upper()


def value(record, key, default=None):
    return record.get(key, default) if isinstance(record, Mapping) else getattr(record, key, default)


def product_payload(product) -> dict:
    data = {key: value(product, key) for key in (
        "id", "name", "clause_name", "category", "insurer", "image_url",
        "description", "target_group", "status",
    )}
    data["highlights"] = value(product, "highlights") or []
    for key in ("min_premium", "max_premium"):
        price = value(product, key)
        data[key] = float(price) if price is not None else None
    return data


def validate_eligibility(product, member) -> int:
    """Check the published rag range for demo pricing; this is not underwriting."""
    birthday = value(member, "birth_date")
    if isinstance(birthday, str):
        birthday = date.fromisoformat(birthday)
    current = today()
    age = current.year - birthday.year - ((current.month, current.day) < (birthday.month, birthday.day))
    target = value(product, "target_group") or ""
    limits = re.search(r"(\d+)\s*(天|周岁|岁)?\s*[-—–~～至]\s*(\d+)\s*(?:周岁|岁)", target)
    if birthday > current or age > 120:
        raise HTTPException(422, "被保险人出生日期不正确")
    if not limits:
        raise HTTPException(422, "该产品尚未配置可识别的年龄范围，暂不支持自助模拟报价")
    minimum, unit, maximum = limits.groups()
    below_minimum = ((current - birthday).days < int(minimum)) if unit == "天" else age < int(minimum)
    if below_minimum or age > int(maximum):
        raise HTTPException(422, f"被保险人年龄不符合该产品适用范围：{target}")
    if "玫瑰版" in value(product, "name", "") and value(member, "gender") != "female":
        raise HTTPException(422, "该产品为女性专属，请选择符合条件的被保险人")
    return age
