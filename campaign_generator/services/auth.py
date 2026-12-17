"""Env-backed authentication for Admin (single) and Sales (multi-account)."""

import hmac
import json
from dataclasses import dataclass


@dataclass(frozen=True)
class UserAccount:
    username: str
    password: str
    role: str  # "admin" or "sales"
    name: str

    def to_session_dict(self):
        return {
            "username": self.username,
            "role": self.role,
            "name": self.name,
        }


class AuthService:
    """Parse Admin and Sales accounts from environment/Flask config."""

    def __init__(self, config):
        self.accounts = self._load_accounts(config or {})

    def _load_accounts(self, config):
        accounts = {}

        admin_spec = (config.get("ADMIN_ACCOUNTS") or config.get("ADMIN_ACCOUNT") or "").strip()
        if admin_spec:
            for acct in self._parse_account_list(admin_spec, role="admin"):
                accounts[acct.username.lower()] = acct
        else:
            admin_user = (config.get("ADMIN_USERNAME") or "").strip()
            admin_pass = config.get("ADMIN_PASSWORD") or ""
            if admin_user and admin_pass:
                accounts[admin_user.lower()] = UserAccount(
                    username=admin_user,
                    password=admin_pass,
                    role="admin",
                    name=(config.get("ADMIN_NAME") or admin_user).strip(),
                )

        sales_raw = (config.get("SALES_ACCOUNTS") or "").strip()
        if sales_raw:
            for acct in self._parse_account_list(sales_raw, role="sales"):
                accounts[acct.username.lower()] = acct

        return accounts

    def _parse_account_list(self, raw, role):
        if raw.startswith("["):
            try:
                items = json.loads(raw)
                parsed = []
                for item in items:
                    if not isinstance(item, dict):
                        continue
                    u = str(item.get("username", "")).strip()
                    p = str(item.get("password", ""))
                    if u and p:
                        parsed.append(
                            UserAccount(
                                username=u,
                                password=p,
                                role=role,
                                name=str(item.get("name") or u).strip(),
                            )
                        )
                return parsed
            except ValueError:
                return []

        parsed = []
        for chunk in raw.replace("\n", ",").split(","):
            chunk = chunk.strip()
            if not chunk:
                continue
            acct = self._parse_entry(chunk, role=role)
            if acct:
                parsed.append(acct)
        return parsed

    def _parse_entry(self, entry, role):
        parts = entry.split(":", 2)
        if len(parts) < 2:
            return None
        username = parts[0].strip()
        password = parts[1]
        name = parts[2].strip() if len(parts) == 3 and parts[2].strip() else username
        if not username or not password:
            return None
        return UserAccount(username=username, password=password, role=role, name=name)

    def authenticate(self, username, password):
        if not isinstance(username, str) or not isinstance(password, str):
            return None
        key = username.strip().lower()
        account = self.accounts.get(key)
        if not account:
            return None
        if not hmac.compare_digest(account.password, password):
            return None
        return account
