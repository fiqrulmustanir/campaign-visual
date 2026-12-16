"""Safe image fetching proxy for PDF export and preview fallback."""

import ipaddress
import re
import socket
import urllib.error
import urllib.parse
import urllib.request

MAX_IMAGE_BYTES = 15 * 1024 * 1024
REQUEST_TIMEOUT_SEC = 12
MAX_REDIRECTS = 5
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def extract_google_drive_id(url: str) -> str | None:
    """Return Google Drive file ID from common share/thumbnail URLs, if present."""
    if not url:
        return None
    m = re.search(r"drive\.google\.com/file/d/([a-zA-Z0-9_-]+)", url)
    if m:
        return m.group(1)
    m = re.search(r"lh3\.googleusercontent\.com/d/([a-zA-Z0-9_-]+)", url)
    if m:
        return m.group(1)
    if "google.com" in url:
        m = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", url)
        if m:
            return m.group(1)
    return None


def _is_public_ip(ip_str: str) -> bool:
    ip = ipaddress.ip_address(ip_str)
    return not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_http_url(url: str) -> str:
    """Validate that url is an http(s) URL pointing to a public IP."""
    cleaned = (url or "").strip()
    if not cleaned:
        raise ValueError("URL gambar kosong.")
    parsed = urllib.parse.urlsplit(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("URL gambar harus menggunakan http:// atau https://.")

    hostname = parsed.hostname.strip().lower()
    if hostname in ("localhost", "localhost.localdomain"):
        raise ValueError("Host lokal tidak diizinkan.")

    try:
        infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValueError(f"Host tidak dapat dijangkau: {hostname}") from exc

    ips = {info[4][0].split("%")[0] for info in infos if info and info[4]}
    if not ips or any(not _is_public_ip(ip) for ip in ips):
        raise ValueError("Alamat IP tujuan tidak diizinkan.")
    return cleaned


def _sniff_image_mime(data: bytes, content_type: str) -> str | None:
    ct = (content_type or "").split(";", 1)[0].strip().lower()
    if ct.startswith("image/"):
        return ct
    if ct in ("", "application/octet-stream", "binary/octet-stream"):
        if data.startswith(b"\xff\xd8\xff"):
            return "image/jpeg"
        if data.startswith(b"\x89PNG\r\n\x1a\n"):
            return "image/png"
        if data.startswith((b"GIF87a", b"GIF89a")):
            return "image/gif"
        if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            return "image/webp"
    return None


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        next_req = super().redirect_request(req, fp, code, msg, headers, newurl)
        if next_req is not None:
            validate_public_http_url(next_req.full_url)
        return next_req


class ImageProxyService:
    """Fetches external campaign images safely with Google Drive fallbacks."""

    def candidate_urls(self, url: str) -> list[str]:
        cleaned = validate_public_http_url(url)
        drive_id = extract_google_drive_id(cleaned)
        if not drive_id:
            return [cleaned]
        candidates = [
            f"https://drive.google.com/thumbnail?id={drive_id}&sz=w1600",
            f"https://lh3.googleusercontent.com/d/{drive_id}=w1600",
            f"https://drive.google.com/uc?export=download&id={drive_id}",
        ]
        if cleaned not in candidates:
            candidates.append(cleaned)
        return candidates

    def fetch(self, url: str) -> tuple[bytes, str]:
        candidates = self.candidate_urls(url)
        opener = urllib.request.build_opener(_SafeRedirectHandler())
        last_error: Exception | None = None

        for candidate in candidates:
            try:
                validate_public_http_url(candidate)
                req = urllib.request.Request(
                    candidate,
                    headers={
                        "User-Agent": USER_AGENT,
                        "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                    },
                )
                with opener.open(req, timeout=REQUEST_TIMEOUT_SEC) as resp:
                    if getattr(resp, "status", 200) >= 400:
                        raise ValueError(f"HTTP {resp.status}")
                    raw = resp.read(MAX_IMAGE_BYTES + 1)
                    if len(raw) > MAX_IMAGE_BYTES:
                        raise ValueError("Ukuran gambar melebihi batas 15MB.")
                    mime = _sniff_image_mime(raw, resp.headers.get("Content-Type", ""))
                    if not mime:
                        raise ValueError("Respon bukan file gambar yang valid.")
                    return raw, mime
            except (ValueError, urllib.error.URLError, TimeoutError, OSError) as exc:
                last_error = exc
                continue

        raise ValueError(f"Gagal mengambil gambar: {last_error}")
