"""Prepare email content only; sending remains an explicit action in the mail client."""

from urllib.parse import urlencode, quote, urlsplit

from ..models import Campaign


class EmailDraftService:
    def create(self, data, pdf_link, cc_map):
        campaign = Campaign.from_dict(data)
        if not isinstance(pdf_link, str) or urlsplit(pdf_link).scheme not in {"https", "http"} or not urlsplit(pdf_link).netloc:
            raise ValueError("Link PDF harus berupa URL HTTP atau HTTPS.")
        if not isinstance(cc_map, dict):
            raise ValueError("Daftar CC harus berupa objek.")
        recipients = cc_map.get(campaign.email_type.lower(), [])
        if not isinstance(recipients, list) or any(
            not isinstance(value, str) or "\n" in value or "\r" in value for value in recipients
        ):
            raise ValueError("CC harus berupa daftar alamat email.")    
        brand = data["brand_name"]
        period = data.get("campaign_period", "")
        if period.strip() == "-":
            period = ""
        subject = f"Campaign Visual - {campaign.email_type} - {brand}"
        if period:
            subject += f" ({period})"
        lines = ["Dear Rekan - Rekan,", "", f"Berikut terlampir Campaign Visual untuk campaign {brand}.", "", f"Brand         : {brand}"]
        if period:
            lines.append(f"Periode       : {period}")
        lines.extend(["", "File PDF Campaign Visual dapat diakses melalui link berikut:", pdf_link])
        visuals = self._visual_links(campaign)
        if visuals:
            lines.extend(["", *visuals])
        lines.extend(["", "Terima Kasih"])
        body = "\n".join(lines)
        params = {"subject": subject, "body": body}
        if recipients:
            params["cc"] = ";".join(recipients)
        return {"subject": subject, "body": body, "cc": recipients, "mailto": "mailto:?" + urlencode(params, quote_via=quote)}

    def _visual_links(self, campaign):
        data = campaign.data
        kind = data["campaign_type"]
        if kind == "Kuponku SMS":
            return [
                f"Key Visual Content {i} : {item['url_key_visual']}"
                for i, item in enumerate(data.get("campaign_contents", []), 1)
                if item.get("url_key_visual") and not str(item["url_key_visual"]).startswith("data:")
            ]
        if kind == "Kuponku Performax":
            urls = [url.strip() for url in data.get("key_visual", "").splitlines() if url.strip()]
            return [f"Key Visual{' ' + str(i) if len(urls) > 1 else ''} : {url}" for i, url in enumerate(urls, 1)]
        if kind in {"WhatsApp LBA", "WhatsApp Targeted", "WhatsApp LBA/TGT"}:
            if data.get("format") == "Carrousel":
                return [
                    f"Card {i} Image : {item['image']}"
                    for i, item in enumerate(data.get("cards", []), 1)
                    if item.get("image") and not str(item["image"]).startswith("data:")
                ]
            if data.get("key_visual") and not str(data["key_visual"]).startswith("data:"):
                return [f"Key Visual : {data['key_visual']}"]
        return []
