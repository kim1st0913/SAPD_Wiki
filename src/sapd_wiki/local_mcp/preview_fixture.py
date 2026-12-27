"""Deterministic preview inputs in a new private directory, never an existing database."""

from contextlib import closing
from hashlib import sha256
from pathlib import Path
import sqlite3
import struct
import zlib

from .dev_fixture import create_dev_formal_base

SCHEMA = Path(__file__).resolve().parents[3] / "config" / "sql"
DOCUMENT = "base:content_document:isolated-preview"
SIZES = (786432, 1012167, 1048576, 1048577)
STAMP = "2026-12-27T00:00:00Z"


def _png(size, index):
    """A 96x64 two-tone grid with a valid, sized ancillary chunk for transport tests."""
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    pixels = b"".join(
        b"\0" + bytes(40 if ((x // (index * 4)) + y // 8) % 2 else 232 for x in range(96))
        for y in range(64))
    head = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 96, 64, 8, 0, 0, 0, 0))
    tail = chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b"")
    return head + chunk(b"saPd", b"x" * (size - len(head) - len(tail) - 12)) + tail


def create_preview_fixture(root: Path):
    root.mkdir(mode=0o700, exist_ok=False)
    base = create_dev_formal_base(root)
    assets = root / "preview-assets.sqlite3"
    assets.touch(mode=0o600, exist_ok=False)
    previews = []
    with closing(sqlite3.connect(base)) as source, closing(sqlite3.connect(assets)) as media, source, media:
        source.executescript((SCHEMA / "content-query-schema-v1.sql").read_text())
        media.executescript((SCHEMA / "content-asset-schema-v1.sql").read_text())
        source_hash = sha256(b"synthetic-preview-document").hexdigest()
        source.execute("""
            INSERT INTO content_documents
            VALUES ('doc', ?, 'preview', '合成预览图测试', 'pdf', 1, 'fixture', 'never',
                    'synthetic.pdf', ?, 'demo', '1', '{}', ?, ?)
        """, (DOCUMENT, source_hash, STAMP, STAMP))
        for n, size in enumerate(SIZES, 1):
            raw = _png(size, n)
            digest = sha256(raw).hexdigest()
            ref, title = f"{DOCUMENT}:page:{n:03d}", f"合成预览图第{n}页"
            locator = f"pdf-page:{n}"
            source.execute("""
                INSERT INTO content_fragments
                VALUES (?, ?, 'doc', 'pdf_page', ?, ?, ?, '', ?, 'text_layer', ?, '{}', ?, ?)
            """, (str(n), ref, n, title, title, locator, sha256(title.encode()).hexdigest(), STAMP, STAMP))
            source.execute("""
                INSERT INTO content_relations VALUES (?, ?, ?, ?, 'contains', '包含', ?, '{}', ?, ?)
            """, (str(n), f"{DOCUMENT}:contains:{n}", DOCUMENT, ref, n, STAMP, STAMP))
            source.execute("""
                INSERT INTO content_source_evidence VALUES (?, ?, ?, ?, 'fixture', ?, '{}', ?)
            """, (str(n), ref, source_hash, locator, digest, STAMP))
            media.execute("INSERT INTO content_assets VALUES (?, 'image/png', 'png', ?, ?, ?)",
                          (digest, size, raw, STAMP))
            media.execute("""
                INSERT INTO document_assets VALUES (?, ?, ?, 'page-preview', ?, ?, '{}', ?, ?)
            """, (str(n), ref, digest, n, f"preview-{n}.png", STAMP, STAMP))
            previews.append({"canonical_ref": ref, "byte_count": size, "asset_hash": digest})
    return base, assets, previews
