from enum import Enum


class UserRole(str, Enum):
    STUDENT = "student"
    ORGANIZER = "organizer"
    ADMIN = "admin"


class EventCategory(str, Enum):
    MINAT_BAKAT = "minat_bakat"
    KEWIRAUSAHAAN = "kewirausahaan"
    MANAJERIAL = "manajerial"
    KEILMIAHAN = "keilmiahan"


class EventType(str, Enum):
    LOMBA = "lomba"
    BOOTCAMP = "bootcamp"
    OPREC = "oprec"
    WORKSHOP = "workshop"
    FUNMATCH = "funmatch"
    BAZAR = "bazar"
    RISET = "riset"


class EventStatus(str, Enum):
    PENDING = "pending"
    PUBLISHED = "published"
    REJECTED = "rejected"


class TeamPostStatus(str, Enum):
    OPEN = "open"
    CLOSED = "closed"
