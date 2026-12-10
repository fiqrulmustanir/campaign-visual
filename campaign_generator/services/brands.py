"""Parse Google Sheets exports using Python's CSV parser."""

import csv
import io
import re


class CsvTable:
    def __init__(self, text):
        if not isinstance(text, str):
            raise ValueError("CSV harus berupa teks.")
        text = text.lstrip("\ufeff")
        if not text.strip():
            raise ValueError("CSV tidak boleh kosong.")
        if text.lstrip().startswith("<"):
            raise ValueError("Sumber mengembalikan HTML, bukan CSV. Periksa akses dan nama tab Google Sheets.")
        try:
            rows = list(csv.reader(io.StringIO(text), strict=True))
        except csv.Error as error:
            raise ValueError("Format CSV tidak valid.") from error
        self.headers = [value.strip().lower() for value in rows[0]]
        self.rows = rows[1:]

    def column(self, *names, fallback=None):
        return next((i for i, header in enumerate(self.headers) if header in names), fallback)

    @staticmethod
    def cell(row, index):
        return row[index].strip() if index is not None and index < len(row) else ""


class BrandCsvParser:
    """Accept named columns and the original positional spreadsheet layout."""

    def parse(self, text):
        table = CsvTable(text)
        columns = {
            "name": table.column("nama brand", fallback=2),
            "mid": table.column("mid", fallback=3),
            "display": table.column("brand_display", "brand display", fallback=4),
            "masking": table.column("brand_masking", "brand masking", fallback=6),
            "pt": table.column("nama pt", fallback=1),
            "logoUrl": table.column("brand_logo", "logo", "logo url", fallback=5),
        }
        brands = [
            {field: table.cell(row, index) for field, index in columns.items()}
            for row in table.rows
        ]
        return [brand for brand in brands if brand["name"]]


class EmailCCParser:
    def parse(self, text):
        table = CsvTable(text)
        type_index = table.column("campaign type", "tipe", "type", "tipe campaign")
        email_index = table.column("email cc", "email", "cc")
        if type_index is None or email_index is None:
            raise ValueError("Tab Email CC harus memiliki kolom Campaign Type dan Email CC.")
        result = {}
        for row in table.rows:
            campaign_type = table.cell(row, type_index).lower()
            addresses = [value.strip() for value in re.split(r"[,;]", table.cell(row, email_index)) if value.strip()]
            if campaign_type and addresses:
                result[campaign_type] = addresses
        return result
