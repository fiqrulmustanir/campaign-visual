"""Campaign exports keep all channel-specific data intact."""

import json

from ..models import Campaign


class CampaignExportService:
    def export(self, data):
        campaign = Campaign.from_dict(data)
        return campaign.filename, json.dumps(campaign.data, ensure_ascii=False, indent=2)
