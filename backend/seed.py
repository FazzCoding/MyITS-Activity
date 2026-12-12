from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core.database import Base, SessionLocal, engine
from app.core.enums import EventCategory, EventStatus, EventType, TeamPostStatus, UserRole
from app.core.security import hash_password
from app.models import Event, TeamPost, User

DEMO_USERS = [
    {
        "name": "Admin myITS Activity",
        "email": "admin@sinergi.its.ac.id",
        "password": "AdminITS2026!",
        "role": UserRole.ADMIN.value,
        "department": "Direktorat Kemahasiswaan ITS",
    },
    {
        "name": "Panitia HMTC ITS",
        "email": "organizer@sinergi.its.ac.id",
        "password": "OrganizerITS2026!",
        "role": UserRole.ORGANIZER.value,
        "department": "Teknik Informatika",
    },
    {
        "name": "BEM ITS",
        "email": "bem@sinergi.its.ac.id",
        "password": "OrganizerITS2026!",
        "role": UserRole.ORGANIZER.value,
        "department": "Badan Eksekutif Mahasiswa ITS",
    },
    {
        "name": "UKM Futsal ITS",
        "email": "futsal@sinergi.its.ac.id",
        "password": "OrganizerITS2026!",
        "role": UserRole.ORGANIZER.value,
        "department": "Unit Kegiatan Mahasiswa",
    },
    {
        "name": "ITS Startup Hub",
        "email": "startup@sinergi.its.ac.id",
        "password": "OrganizerITS2026!",
        "role": UserRole.ORGANIZER.value,
        "department": "Inkubator Bisnis & Kewirausahaan",
    },
    {
        "name": "Budi Santoso",
        "email": "student@sinergi.its.ac.id",
        "password": "StudentITS2026!",
        "role": UserRole.STUDENT.value,
        "department": "Teknik Informatika",
    },
]

PRIMARY_DEMO_EMAILS = {
    "admin@sinergi.its.ac.id",
    "organizer@sinergi.its.ac.id",
    "student@sinergi.its.ac.id",
}


def build_demo_events(organizers_by_email: dict[str, User]) -> list[dict]:
    now = datetime.now(timezone.utc)
    hmtc_id = organizers_by_email["organizer@sinergi.its.ac.id"].id
    bem_id = organizers_by_email["bem@sinergi.its.ac.id"].id
    futsal_id = organizers_by_email["futsal@sinergi.its.ac.id"].id
    startup_id = organizers_by_email["startup@sinergi.its.ac.id"].id

    return [
        {
            "organizer_id": hmtc_id,
            "title": "Schematics National Programming Contest 2026",
            "category": EventCategory.KEILMIAHAN.value,
            "type": EventType.LOMBA.value,
            "description": (
                "Kompetisi pemrograman kompetitif tingkat nasional yang diselenggarakan "
                "mahasiswa Teknik Informatika ITS untuk mengasah algoritma dan pemecahan masalah."
            ),
            "registration_url": "https://schematics.its.ac.id/daftar/npc-2026",
            "poster_url": "https://placehold.co/800x450?text=Schematics+NPC+2026",
            "quota": 50,
            "deadline": now + timedelta(days=14),
            "start_date": now + timedelta(days=20),
            "end_date": now + timedelta(days=21),
            "status": EventStatus.PUBLISHED.value,
        },
        {
            "organizer_id": startup_id,
            "title": "ITS Startup & Business Plan Bootcamp",
            "category": EventCategory.KEWIRAUSAHAAN.value,
            "type": EventType.BOOTCAMP.value,
            "description": (
                "Program intensif 3 hari untuk mahasiswa ITS yang ingin merancang validasi ide, "
                "model bisnis, dan pitch deck bersama mentor startup."
            ),
            "registration_url": "https://forms.gle/its-startup-bootcamp-2026",
            "poster_url": "https://placehold.co/800x450?text=ITS+Startup+Bootcamp",
            "quota": 40,
            "deadline": now + timedelta(days=10),
            "start_date": now + timedelta(days=15),
            "end_date": now + timedelta(days=17),
            "status": EventStatus.PUBLISHED.value,
        },
        {
            "organizer_id": bem_id,
            "title": "Open Recruitment Panitia GERIGI ITS 2026",
            "category": EventCategory.MANAJERIAL.value,
            "type": EventType.OPREC.value,
            "description": (
                "Pendaftaran staf kepanitiaan GERIGI ITS 2026 untuk divisi acara, "
                "hubungan masyarakat, perlengkapan, dan pendamping mahasiswa baru."
            ),
            "registration_url": "https://linktr.ee/oprecgerigiits2026",
            "poster_url": None,
            "quota": None,
            "deadline": now + timedelta(days=12),
            "start_date": now + timedelta(days=25),
            "end_date": now + timedelta(days=60),
            "status": EventStatus.PUBLISHED.value,
        },
        {
            "organizer_id": futsal_id,
            "title": "ITS Futsal Funmatch Antar Departemen",
            "category": EventCategory.MINAT_BAKAT.value,
            "type": EventType.FUNMATCH.value,
            "description": (
                "Ajang pertandingan futsal persahabatan lintas departemen di GOR Pertamina ITS "
                "untuk membangun jejaring dan kebugaran mahasiswa."
            ),
            "registration_url": "https://forms.gle/its-futsal-funmatch-2026",
            "poster_url": "https://placehold.co/800x450?text=ITS+Futsal+Funmatch",
            "quota": 32,
            "deadline": now + timedelta(days=7),
            "start_date": now + timedelta(days=9),
            "end_date": now + timedelta(days=9),
            "status": EventStatus.PUBLISHED.value,
        },
        {
            "organizer_id": hmtc_id,
            "title": "Workshop Riset dan Publikasi PKM 2026",
            "category": EventCategory.KEILMIAHAN.value,
            "type": EventType.WORKSHOP.value,
            "description": (
                "Pelatihan penulisan proposal riset PKM dan strategi publikasi ilmiah "
                "bersama dosen pembimbing dan peraih medali PIMNAS."
            ),
            "registration_url": "https://forms.gle/workshop-pkm-its-2026",
            "poster_url": None,
            "quota": 60,
            "deadline": now + timedelta(days=18),
            "start_date": now + timedelta(days=22),
            "end_date": now + timedelta(days=22),
            "status": EventStatus.PENDING.value,
        },
        {
            "organizer_id": startup_id,
            "title": "Bazar Kewirausahaan Mahasiswa Plaza Dr. Angka",
            "category": EventCategory.KEWIRAUSAHAAN.value,
            "type": EventType.BAZAR.value,
            "description": (
                "Kesempatan buka tenant kuliner dan produk kreatif mahasiswa ITS "
                "di area Plaza Dr. Angka selama pekan dies natalis."
            ),
            "registration_url": "https://linktr.ee/bazarkwuits2026",
            "poster_url": "https://placehold.co/800x450?text=Bazar+KWU+ITS",
            "quota": None,
            "deadline": now + timedelta(days=16),
            "start_date": now + timedelta(days=24),
            "end_date": now + timedelta(days=26),
            "status": EventStatus.PENDING.value,
        },
    ]


def build_demo_team_posts(student_id: int, schematics_event_id: int | None) -> list[dict]:
    return [
        {
            "creator_id": student_id,
            "event_id": schematics_event_id,
            "competition_name": "Schematics National Programming Contest 2026",
            "category": EventCategory.KEILMIAHAN.value,
            "roles_needed": "Competitive Programmer (C++ / Python)",
            "slots_needed": 1,
            "description": (
                "Tim sudah berisi 2 orang dari Teknik Informatika. Mencari 1 rekan yang nyaman "
                "mengerjakan soal graph, dynamic programming, atau struktur data."
            ),
            "whatsapp_contact": "081234567890",
            "status": TeamPostStatus.OPEN.value,
        },
        {
            "creator_id": student_id,
            "event_id": None,
            "competition_name": "GEMASTIK XIX — Divisi Pengembangan Perangkat Lunak",
            "category": EventCategory.KEILMIAHAN.value,
            "roles_needed": "UI/UX Designer, Frontend Developer",
            "slots_needed": 2,
            "description": (
                "Mencari anggota tim lintas departemen untuk membangun prototipe aplikasi "
                "layanan kampus cerdas. Backend dan ide proposal sudah disiapkan."
            ),
            "whatsapp_contact": "081355667788",
            "status": TeamPostStatus.OPEN.value,
        },
        {
            "creator_id": student_id,
            "event_id": None,
            "competition_name": "National Business Case Competition 2026",
            "category": EventCategory.KEWIRAUSAHAAN.value,
            "roles_needed": "Financial Analyst, Pitch Deck Designer",
            "slots_needed": 1,
            "description": (
                "Butuh rekan yang kuat di analisis finansial dan penyusunan slide presentasi "
                "untuk lomba business case eksternal tingkat nasional."
            ),
            "whatsapp_contact": "+62 857-9900-1122",
            "status": TeamPostStatus.OPEN.value,
        },
    ]


def seed() -> None:
    Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        created_users = 0
        users_by_email: dict[str, User] = {}

        for account in DEMO_USERS:
            existing_user = db.execute(
                select(User).where(User.email == account["email"])
            ).scalar_one_or_none()

            if existing_user is None:
                user = User(
                    name=account["name"],
                    email=account["email"],
                    password_hash=hash_password(account["password"]),
                    role=account["role"],
                    department=account["department"],
                )
                db.add(user)
                db.flush()
                users_by_email[account["email"]] = user
                created_users += 1
            else:
                users_by_email[account["email"]] = existing_user

        student = users_by_email["student@sinergi.its.ac.id"]
        created_events = 0
        events_by_title: dict[str, Event] = {}

        for event_data in build_demo_events(users_by_email):
            existing_event = db.execute(
                select(Event).where(
                    Event.organizer_id == event_data["organizer_id"],
                    Event.title == event_data["title"],
                )
            ).scalar_one_or_none()

            if existing_event is None:
                event = Event(**event_data)
                db.add(event)
                db.flush()
                events_by_title[event.title] = event
                created_events += 1
            else:
                events_by_title[existing_event.title] = existing_event

        schematics_event = events_by_title.get("Schematics National Programming Contest 2026")
        created_team_posts = 0

        for post_data in build_demo_team_posts(
            student.id,
            schematics_event.id if schematics_event else None,
        ):
            existing_post = db.execute(
                select(TeamPost).where(
                    TeamPost.creator_id == student.id,
                    TeamPost.competition_name == post_data["competition_name"],
                )
            ).scalar_one_or_none()

            if existing_post is None:
                db.add(TeamPost(**post_data))
                created_team_posts += 1

        db.commit()

    print(
        f"Seed complete: {created_users} new users, "
        f"{created_events} new events, {created_team_posts} new team posts."
    )
    print("\nPrimary demo accounts:")
    for account in DEMO_USERS:
        if account["email"] in PRIMARY_DEMO_EMAILS:
            print(f"  - [{account['role']}] email={account['email']} | password={account['password']}")
    print("\nAdditional prototype organizers:")
    for account in DEMO_USERS:
        if account["email"] not in PRIMARY_DEMO_EMAILS:
            print(f"  - [{account['name']}] email={account['email']}")


if __name__ == "__main__":
    seed()
