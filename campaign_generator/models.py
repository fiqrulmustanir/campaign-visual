"""Data contracts shared by the HTTP layer and campaign services."""

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class Campaign:
    """Preserve channel-specific fields while validating the common envelope."""

    data: dict[str, Any]

    TYPES = {
        "Kuponku SMS": "kuponku-sms",
        "Kuponku Meta": "kuponku-meta",
        "SMS LBA/TGT": "sms-lba",
        "SMS LBA": "sms-lba",
        "SMS Targeted": "sms-lba",
        "Medsos": "medsos",
        "WhatsApp LBA/TGT": "whatsapp-lba",
        "WhatsApp LBA": "whatsapp-lba",
        "WhatsApp Targeted": "whatsapp-lba",
        "Kuponku Performax": "kuponku-performax",
    }

    @classmethod
    def from_dict(cls, data):
        if not isinstance(data, dict):
            raise ValueError("Campaign harus berupa objek JSON.")
        for field in ("campaign_type", "brand_name"):
            if not isinstance(data.get(field), str) or not data[field].strip():
                raise ValueError(f"{field} wajib diisi dengan teks.")
        if data["campaign_type"] not in cls.TYPES:
            raise ValueError("Jenis campaign tidak dikenal.")
        for field in ("campaign_period", "key_visual"):
            if field in data and not isinstance(data[field], str):
                raise ValueError(f"{field} harus berupa teks.")
        for field in ("campaign_contents", "cards"):
            if field in data and (
                not isinstance(data[field], list)
                or any(not isinstance(item, dict) for item in data[field])
            ):
                raise ValueError(f"{field} harus berupa daftar objek.")
        if data.get("meta_ads") is not None and not isinstance(data["meta_ads"], dict):
            raise ValueError("meta_ads harus berupa objek.")
        return cls(dict(data))

    @property
    def filename(self):
        return f"{self.TYPES[self.data['campaign_type']]}-campaign.json"

    @property
    def email_type(self):
        campaign_type = self.data["campaign_type"]
        if campaign_type in {"WhatsApp LBA", "WhatsApp Targeted"}:
            return "WhatsApp LBA/TGT"
        return campaign_type
