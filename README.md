# myITS Activity

*Satu Pintu untuk Seluruh Peluang Pengembangan Diri di ITS.*

> **Catatan:** *myITS Activity* adalah proyek portofolio independen yang terinspirasi dari bahasa desain ekosistem myITS dan bukan merupakan layanan resmi Institut Teknologi Sepuluh Nopember (ITS).

myITS Activity adalah aplikasi web agregator kegiatan mahasiswa Institut Teknologi Sepuluh Nopember (ITS) yang dibangun sebagai proyek pribadi (*solo rebuild*) dengan arsitektur ringan. Platform ini menghimpun informasi kegiatan lintas 4 bidang pengembangan ITS (`minat_bakat`, `kewirausahaan`, `manajerial`, `keilmiahan`) dan 7 tipe kegiatan (`lomba`, `bootcamp`, `oprec`, `workshop`, `funmatch`, `bazar`, `riset`), dilengkapi **Event Tersimpan (Bookmark)**, **Papan Cari Tim Lomba** dengan kontak WhatsApp langsung, **Kalender Interaktif**, tema **Light/Dark Mode**, serta switcher bahasa **ID/EN**.

---

## Fitur Utama per Role

### Publik / Pengunjung
- **Explore Event (`index.html`):** Pencarian kata kunci (`q`), filter berdasarkan bidang, tipe kegiatan, dan ketersediaan (`Dibuka`/`Ditutup` berdasarkan batas waktu pendaftaran), lengkap dengan pagination.
- **Detail Event (`event-detail.html`):** Informasi jadwal (WIB), deskripsi, kapasitas opsional, tampilan poster dinamis (hanya dirender jika tersedia), dan tombol utama menuju tautan pendaftaran eksternal resmi penyelenggara.
- **Kalender Interaktif (`calendar.html`):** Tampilan bulanan (`Sen`–`Min`) untuk memantau batas pendaftaran (*deadline*) dan jadwal mulai kegiatan dalam zona waktu WIB, dilengkapi filter bidang, jenis tanggal, dan panel agenda harian responsif.
- **Papan Cari Tim Lomba (`teams.html`):** Daftar pencarian anggota tim untuk event di myITS Activity maupun lomba eksternal dengan filter bidang/status dan tautan kontak langsung via WhatsApp (`https://wa.me/...`).

### Mahasiswa (`student`)
- **Event Tersimpan (`bookmarks.html`):** Menyimpan dan menghapus event favorit dari halaman detail maupun halaman daftar tersimpan.
- **Filter Kalender Tersimpan:** Opsi *Hanya Event Tersimpan* di halaman kalender.
- **Kelola Postingan Cari Tim:** Membuat postingan cari tim (terhubung ke event myITS Activity atau lomba eksternal), mengubah status pencarian (`open` <-> `closed`), dan menghapus postingan milik sendiri.

### Penyelenggara (`organizer`)
- **Dashboard Organizer (`organizer.html`):** Membuat, mengubah, dan menghapus event milik sendiri beserta tautan pendaftaran eksternal (`registration_url`) dan kapasitas opsional (`quota`). Event baru otomatis masuk status `pending`; mengedit event yang sudah `published` tetap mempertahankan status `published`.

### Admin (`admin`)
- **Panel Moderasi (`admin.html`):** Meninjau antrean pengajuan event (`pending`, `published`, `rejected`, `all`), memeriksa tautan pendaftaran panitia, lalu menyetujui (`published`) atau menolak (`rejected`).

### Pengalaman Antarmuka
- **App Shell ala myITS:** Sidebar navigasi vertikal (menjadi drawer geser di layar `<= 900px`) dengan ikon SVG inline dan Top Bar ringkas.
- **Light & Dark Mode:** Pengelolaan tema melalui CSS custom properties (`:root` dan `html[data-theme="dark"]`) yang disimpan di `localStorage` (`sinergi_theme`) tanpa kedipan saat perpindahan halaman.
- **Dwibahasa ID / EN:** Switcher bahasa langsung tanpa reload halaman (`localStorage` key `sinergi_lang`), menyinkronkan label UI dan format tanggal WIB secara otomatis sambil menjaga konten buatan pengguna tetap asli.

---

## Tech Stack & Arsitektur

| Lapisan | Teknologi |
|---|---|
| **Backend** | Python 3.11+, FastAPI, SQLAlchemy, Pydantic, PyJWT (Bearer), `bcrypt`, `python-dotenv` |
| **Database** | SQLite (pengembangan lokal) — siap berpindah ke PostgreSQL melalui `DATABASE_URL` tanpa mengubah logika kode |
| **Frontend** | Multi-page HTML5, CSS3 (CSS custom properties), Vanilla JavaScript (zero framework, ES modules, i18n ID/EN) |
| **Dokumentasi API** | Swagger UI bawaan FastAPI di `/docs` |
| **Serving** | Folder `frontend/` di-mount langsung oleh FastAPI via `StaticFiles` (*single-port deployment*) |

Arsitektur backend menerapkan pemisahan lapis tegas: `routers` -> `services` -> `repositories` -> `models`, dengan validasi RBAC dan pengecekan kepemilikan data ditegakkan di sisi server.

---

## Struktur Folder

```text
MyITS-Activity/
├── README.md
├── .env.example
├── .gitignore
├── backend/
│   ├── requirements.txt
│   ├── seed.py
│   └── app/
│       ├── main.py                      # Entry point FastAPI (CORS, router API, StaticFiles)
│       ├── core/
│       │   ├── config.py                # Konfigurasi env (DATABASE_URL, JWT_SECRET, CORS_ORIGINS)
│       │   ├── database.py              # Engine SQLAlchemy, SessionLocal, Base, get_db
│       │   ├── dependencies.py          # Dependency get_current_user & require_role(...)
│       │   ├── enums.py                 # Enum UserRole, EventCategory, EventType, EventStatus, TeamPostStatus
│       │   └── security.py              # Hashing bcrypt & encode/decode JWT
│       ├── models/
│       │   ├── user.py
│       │   ├── event.py
│       │   ├── bookmark.py
│       │   └── team_post.py
│       ├── schemas/
│       │   ├── auth_schema.py
│       │   ├── event_schema.py
│       │   ├── bookmark_schema.py
│       │   └── team_post_schema.py
│       ├── repositories/
│       │   ├── user_repository.py
│       │   ├── event_repository.py
│       │   ├── bookmark_repository.py
│       │   └── team_post_repository.py
│       ├── services/
│       │   ├── auth_service.py
│       │   ├── event_service.py
│       │   ├── bookmark_service.py
│       │   └── team_post_service.py
│       └── routers/
│           ├── auth_router.py
│           ├── event_router.py
│           ├── bookmark_router.py
│           ├── team_post_router.py
│           ├── organizer_router.py
│           └── admin_router.py
└── frontend/
    ├── index.html                       # Explore event publik
    ├── calendar.html                    # Kalender interaktif bulanan
    ├── teams.html                       # Papan cari tim lomba
    ├── event-detail.html                # Detail event, link daftar eksternal, toggle bookmark
    ├── bookmarks.html                   # Daftar event tersimpan (student)
    ├── organizer.html                   # Dashboard CRUD event (organizer)
    ├── admin.html                       # Panel moderasi event (admin)
    ├── settings.html                    # Pengaturan mode tampilan & bahasa
    ├── personalization.html             # Personalisasi warna aksen & preferensi bidang minat
    ├── login.html
    ├── register.html
    ├── assets/
    │   ├── favicon.svg                  # Favicon SVG lokal bergaya ITS
    │   ├── logo-myits-blue.svg          # Logo myITS untuk Light Mode
    │   ├── logo-myits-white.svg         # Logo myITS untuk Dark Mode
    │   ├── advhum-blue.png              # Logo footer ITS Advancing Humanity (Light Mode)
    │   └── advhum-white.png             # Logo footer ITS Advancing Humanity (Dark Mode)
    ├── css/
    │   ├── tokens.css                   # Token warna Light/Dark Mode, tipografi, spacing, radius
    │   ├── base.css                     # Reset ringan, layout App Shell, utilitas dasar
    │   └── components.css               # Sidebar, topbar, kartu event, kalender, tabel, modal, form
    └── js/
        ├── theme-init.js                # Inisialisasi tema sinkron di <head> (anti-FOUC)
        ├── theme.js                     # Toggle Light/Dark Mode
        ├── i18n.js                      # Kamus & helper dwibahasa ID/EN
        ├── toast.js                     # Notifikasi toast melayang ala myITS Portal
        ├── config.js                    # Deteksi API_BASE_URL, label dinamis, format tanggal WIB
        ├── api.js                       # Wrapper fetch terpusat (Bearer token & parsing error standar)
        ├── auth.js                      # Sesi login, role guard, render sidebar/topbar & switcher bahasa
        ├── quick-search.js              # Modal pencarian cepat (Ctrl+K / Cmd+K) dengan cache sesi
        ├── auth-pages.js                # Handler form login & register
        ├── explore.js                   # Filter, pencarian, dan pagination Explore
        ├── calendar.js                  # Grid kalender bulanan & panel agenda harian
        ├── teams.js                     # Papan cari tim, filter, modal buat pos, status & hapus
        ├── event-detail.js              # Detail event & toggle bookmark
        ├── bookmarks.js                 # Daftar & hapus event tersimpan
        ├── organizer.js                 # CRUD event organizer
        ├── admin.js                     # Antrean moderasi admin
        ├── settings.js                  # Pengaturan tema terang/gelap & bahasa
        └── personalization.js           # Pilihan warna aksen & preferensi bidang minat
```

---

## Cara Menjalankan Secara Lokal

### Prasyarat
- Python 3.11 atau lebih baru

### 1. Siapkan Environment & Dependensi

**Windows (PowerShell):**
```powershell
cd MyITS-Activity
Copy-Item .env.example .env

python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
```

**macOS / Linux:**
```bash
cd MyITS-Activity
cp .env.example .env

python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

*(Pastikan nilai `JWT_SECRET` di `.env` diisi string acak minimal 32 karakter.)*

### 2. Isi Data Awal (Seed Database)
Script `seed.py` bersifat idempoten (aman dijalankan berulang tanpa duplikasi) dan mengisi 3 akun demo, 6 contoh event lintas 4 bidang, serta 3 contoh postingan Cari Tim:

```powershell
cd backend
python seed.py
```

### 3. Jalankan Server Lokal

```powershell
uvicorn app.main:app --reload
```

### Alamat Akses
- **Aplikasi Web:** http://127.0.0.1:8000
- **Swagger UI (Dokumentasi API):** http://127.0.0.1:8000/docs
- **Health Check:** http://127.0.0.1:8000/api/health

---

## Akun Demo (Hasil Seed)

| Role | Email | Password |
|---|---|---|
| `admin` | `admin@sinergi.its.ac.id` | `AdminITS2026!` |
| `organizer` | `organizer@sinergi.its.ac.id` | `OrganizerITS2026!` |
| `student` | `student@sinergi.its.ac.id` | `StudentITS2026!` |

---

## Ringkasan Endpoint API

Prefix dasar: `/api`. Format error standar: `{"detail": {"code": "...", "message": "..."}}`.

| Kelompok | Endpoint Utama | Akses / Role |
|---|---|---|
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Public (`register`/`login`), Semua role login (`me`) |
| **Events (Publik)** | `GET /api/events`, `GET /api/events/{event_id}` | Public (hanya event `published`) |
| **Bookmarks** | `GET /api/bookmarks/me`, `POST /api/events/{event_id}/bookmark`, `DELETE /api/events/{event_id}/bookmark` | `student` |
| **Teams (Cari Tim)** | `GET /api/teams`, `POST /api/teams`, `PATCH /api/teams/{team_id}/status`, `DELETE /api/teams/{team_id}` | Public (`GET`), `student` (`POST`), `student` pemilik (`PATCH`/`DELETE`) |
| **Organizer** | `GET /api/organizer/events`, `POST /api/organizer/events`, `PUT /api/organizer/events/{event_id}`, `DELETE /api/organizer/events/{event_id}` | `organizer` (pemilik untuk `PUT`/`DELETE`) |
| **Admin** | `GET /api/admin/events`, `PATCH /api/admin/events/{event_id}/status` | `admin` |

---

## Catatan Deploy Produksi

Aplikasi dirancang *single-port* (FastAPI melayani API sekaligus aset statis `frontend/`). Sebelum deploy ke server produksi (misalnya Render, Railway, atau VPS), siapkan variabel lingkungan berikut:

- **`DATABASE_URL`:** Arahkan ke koneksi PostgreSQL produksi (contoh: `postgresql+psycopg://user:password@host:5432/myits_activity`) dan tambahkan driver PostgreSQL (`psycopg[binary]` atau `psycopg2-binary`) ke dependensi server.
- **`JWT_SECRET`:** Ganti dengan secret acak berentropi tinggi (minimal 32–64 karakter) dan jangan pernah commit file `.env`.
- **`JWT_EXPIRE_MINUTES`:** Atur masa berlaku token sesuai kebutuhan keamanan (default `1440` menit / 24 jam).
- **`CORS_ORIGINS`:** Sesuaikan dengan domain produksi jika frontend diakses dari origin terpisah.
- **Perintah start produksi:** Jalankan tanpa `--reload`, misalnya `uvicorn app.main:app --host 0.0.0.0 --port $PORT` dari direktori `backend/`.

---

## Lisensi

Kode sumber proyek ini dilisensikan di bawah **MIT License** (lihat file [LICENSE](LICENSE)).

Aset merek dan logo ITS (`logo-myits-*.svg`, `advhum-*.png`) tetap merupakan hak milik Institut Teknologi Sepuluh Nopember (ITS) dan hanya digunakan untuk keperluan prototipe portofolio non-komersial.
