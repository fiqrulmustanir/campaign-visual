# Campaign Generator

Aplikasi Flask untuk membuat campaign Kuponku SMS, Meta, SMS LBA/TGT, Medsos,
WhatsApp LBA/TGT, dan Performax. Form, preview, PDF, serta integrasi Google
Sheets dan History mengikuti alur project sebelumnya.

## Menjalankan di Windows

Gunakan Python 3.10 atau lebih baru. Jalankan dari direktori project:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```

Buka <http://127.0.0.1:5000>. Tidak perlu mengaktifkan virtual environment atau
mengubah execution policy PowerShell. Hentikan server dengan Ctrl+C.

Untuk pengembangan dengan reload otomatis:

```powershell
.\.venv\Scripts\python.exe -m flask --app campaign_generator run --debug
```

Aplikasi dijalankan melalui Flask. HTML lama sudah dipecah menjadi template
dan aset; versi HTML tunggal tetap tersedia di riwayat Git.

## Susunan kode

```text
run.py                         Entry point server lokal
campaign_generator/
  __init__.py                  create_app() dan error handler
  config.py                    Konfigurasi aplikasi
  models.py                    Model Campaign dan kontrak data bersama
  views.py                     Class-based HTTP views
  services/
    brands.py                  CsvTable, BrandCsvParser, EmailCCParser
    campaigns.py               CampaignExportService
    email.py                   EmailDraftService
  templates/
    base.html                  Layout, stylesheet, dan script
    index.html                 Navigasi dan susunan halaman
    partials/                  Form per channel, Database, History
  static/
    css/                       Tampilan aplikasi
    fonts/                     Font antarmuka
    pdf/                       Logo, font PDF, dan aset bawaan
    vendor/                    jsPDF dan html2canvas dengan notice aslinya
    js/
      app.js                   CampaignApplication: registrasi dan init
      api.js                   CampaignApi: akses ke service Flask
      runtime.js               State sesi dan registry aksi antarmuka
      pdf-assets.js            PdfAssets: pemuatan font dan branding
      controllers/             Class antarmuka berdasarkan fitur
tests/                         Tes service, API, dan browser
```

Backend menangani pembacaan CSV, validasi envelope campaign, ekspor JSON,
dan penyusunan draft email. Field khusus tiap channel dipertahankan saat ekspor.
Validasi kelengkapan form per channel berada di controller antarmuka.

Preview, interaksi form, dan PDF berjalan di browser karena menggunakan DOM
dan canvas. SmsController, MetaController, SmsLbaController, SocialController,
WhatsappController, dan PerformaxController mengurus masing-masing channel.
BrandController, HistoryController, EmailController, PdfController,
FormController, dan MockupRenderer mengurus fitur bersama.

Controller memanggil aksi lintas fitur melalui registry `actions` dan memakai
state bersama di runtime.js. app.js memasang binding pada window untuk handler
HTML yang sudah ada. Nama method controller harus unik. Data preview masih
disimpan pada properti window.*CampaignData agar terhubung dengan History dan PDF.

Pola Flask mengikuti [application factory](https://flask.palletsprojects.com/en/stable/patterns/appfactories/)
dan [class-based views](https://flask.palletsprojects.com/en/stable/views/).

## Integrasi dan penyimpanan

Pada tab **Database**, masukkan URL Google Sheets yang memiliki tab Brandlist.
Kolom yang dikenali: Nama Brand, MID, Nama PT, Brand_Display, Brand_masking,
dan Brand_logo. Layout posisi kolom lama juga didukung.
Tab opsional Email CC memakai kolom Campaign Type dan Email CC.
CSV diambil browser dari Google, kemudian diproses Flask.

History dan upload PDF memakai deployment Google Apps Script yang sudah ada.
Backend Apps Script tidak disertakan dalam repository asal. Tanpa koneksi itu,
form, preview, PDF lokal, dan ekspor JSON tetap dapat digunakan.
Flask tidak menambahkan database lokal atau menyimpan campaign secara permanen.

URL koneksi tersimpan di localStorage browser. Data dari origin lama tidak
otomatis pindah ke http://127.0.0.1:5000; masukkan kembali URL di tab Database.
Gambar eksternal, Google Sheets, History, dan emoji Twemoji memerlukan internet.
Font utama serta library PDF tersedia secara lokal.

EmailDraftService hanya menyiapkan isi dan tautan mailto. Pengiriman dilakukan
pengguna melalui aplikasi email setelah PDF tersedia di History/Drive.

## Endpoint

| Method | URL | Input JSON | Hasil |
| --- | --- | --- | --- |
| GET | / | — | Halaman campaign |
| POST | /api/brands/parse | csv | Daftar brand |
| POST | /api/email-cc/parse | csv | Pemetaan CC per tipe |
| POST | /api/campaigns/export | Objek campaign | Unduhan JSON |
| POST | /api/email/draft | campaign, pdf_link, cc_map | Subject, body, CC, mailto |

Request dibatasi 8 MB. Input tidak valid menghasilkan respons JSON dengan
field error dan status HTTP yang sesuai.

## Pengujian

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m playwright install chromium
.\.venv\Scripts\python.exe -m pytest -q
```

Untuk tes Python saja, tanpa browser:

```powershell
.\.venv\Scripts\python.exe -m pytest -q -m "not browser"
```

Tes browser menjalankan server sementara dan memeriksa perpindahan tab, form
dinamis, PDF untuk enam channel, ekspor JSON, pemuatan data History, serta
impor brand. Respons Google Sheets disimulasikan; tes tidak mengirim email
atau mengubah data Google/Drive yang sebenarnya.

Catatan sebelum refactor tersedia di [CHANGELOG.md](CHANGELOG.md).
