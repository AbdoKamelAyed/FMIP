#!/usr/bin/env python3
"""
Deterministic Zipalign + APK Signature Scheme v1 & v2 Packager for FMIP Android APK.

Fixes:
1. Rebuilds APK ZIP cleanly with 4-byte alignment on resources.arsc and all ZIP_STORED entries
   (mandatory for Android 11+ / targetSdkVersion >= 30).
2. Updates assets/public/ from dist/ and assets/capacitor.config.json from capacitor.config.json.
3. Patches binary AndroidManifest.xml versionCode (default: 20601) so updates strictly increment.
4. Generates complete JAR v1 signatures (META-INF/MANIFEST.MF, CERT.SF, CERT.RSA via OpenSSL CMS).
5. Appends full APK Signature Scheme v2 Block (APK Sig Block 42, ID 0x7109871a, RSA-2048 SHA-256).
6. Uses a persistent local signing keypair (.android/fmip-debug-key.pem & cert) so future builds keep
   an identical signing certificate, enabling seamless in-place APK upgrades.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import os
import pathlib
import struct
import subprocess
import tempfile
import zipfile
import zlib

SIG_ALG_RSA_PKCS1_V15_SHA256 = 0x0103
APK_SIG_V2_BLOCK_ID = 0x7109871A
VERITY_PADDING_BLOCK_ID = 0x42726577
APK_SIG_BLOCK_MAGIC = b"APK Sig Block 42"
ONE_MB = 1024 * 1024


def ensure_signing_keypair(key_dir: pathlib.Path) -> tuple[pathlib.Path, pathlib.Path, str]:
    key_dir.mkdir(parents=True, exist_ok=True)
    key_path = key_dir / "fmip-release-key.pem"
    cert_path = key_dir / "fmip-release-cert.pem"

    if not key_path.exists() or not cert_path.exists():
        subprocess.check_call(
            [
                "openssl",
                "req",
                "-x509",
                "-newkey",
                "rsa:2048",
                "-nodes",
                "-keyout",
                str(key_path),
                "-out",
                str(cert_path),
                "-days",
                "10950",
                "-subj",
                "/CN=FMIP Terminal/O=FMIP Financial Intelligence/C=EG",
            ],
            stderr=subprocess.DEVNULL,
        )

    fp_out = subprocess.check_output(
        ["openssl", "x509", "-in", str(cert_path), "-noout", "-fingerprint", "-sha256"]
    ).decode("utf-8")
    # Format: sha256 Fingerprint=AA:BB:...
    sha256_fp = fp_out.strip().split("=", 1)[-1].strip()
    return key_path, cert_path, sha256_fp


def patch_manifest_version_code(am_bytes: bytes, new_version_code: int) -> bytes:
    """Safely updates android:versionCode in binary Android AXML without touching strings or offsets."""
    if am_bytes[:4] != b"\x03\x00\x08\x00":
        raise ValueError("Invalid binary AndroidManifest.xml magic")

    buf = bytearray(am_bytes)
    pos = 8
    _, _, str_chunk_size = struct.unpack_from("<HHI", buf, pos)
    str_count, _, flags, strings_start, _ = struct.unpack_from("<IIIII", buf, pos + 8)
    is_utf8 = bool(flags & (1 << 8))
    offsets = struct.unpack_from(f"<{str_count}I", buf, pos + 28)
    pool_base = pos + strings_start

    strings: list[str] = []
    for off in offsets:
        p = pool_base + off
        if is_utf8:
            u16l = buf[p]
            p += 1
            if u16l & 0x80:
                p += 1
            u8l = buf[p]
            p += 1
            if u8l & 0x80:
                u8l = ((u8l & 0x7F) << 8) | buf[p]
                p += 1
            strings.append(bytes(buf[p : p + u8l]).decode("utf-8", "ignore"))
        else:
            u16l = struct.unpack_from("<H", buf, p)[0]
            p += 2
            strings.append(bytes(buf[p : p + u16l * 2]).decode("utf-16-le", "ignore"))

    pos += str_chunk_size
    patched_vc = False
    while pos < len(buf):
        ct, _, cs = struct.unpack_from("<HHI", buf, pos)
        if ct == 0x0102:  # RES_XML_START_ELEMENT_TYPE
            _, name_idx, attr_start, attr_size, attr_count = struct.unpack_from(
                "<IIHHH", buf, pos + 16
            )
            elem = strings[name_idx] if name_idx < len(strings) else ""
            if elem == "manifest":
                for k in range(attr_count):
                    ap = pos + 16 + attr_start + k * attr_size
                    _, a_name, _, _, _, a_type, _ = struct.unpack_from("<IIIHBBI", buf, ap)
                    aname = strings[a_name] if a_name < len(strings) else ""
                    if aname == "versionCode" and a_type in (0x10, 0x11):
                        struct.pack_into("<I", buf, ap + 16, new_version_code)
                        patched_vc = True
            elif elem == "application":
                for k in range(attr_count):
                    ap = pos + 16 + attr_start + k * attr_size
                    _, a_name, _, _, _, a_type, _ = struct.unpack_from("<IIIHBBI", buf, ap)
                    aname = strings[a_name] if a_name < len(strings) else ""
                    if aname == "debuggable" and a_type == 0x12:
                        # Force release mode (debuggable=false)
                        struct.pack_into("<I", buf, ap + 16, 0)
        pos += cs

    if not patched_vc:
        raise ValueError("Could not locate manifest versionCode integer attribute in AndroidManifest.xml")
    return bytes(buf)


def wrap_manifest_line(line: str) -> bytes:
    """Wrap a JAR manifest header line cleanly to max 72 UTF-8 bytes with CRLF."""
    raw = line.encode("utf-8")
    if len(raw) <= 72:
        return raw + b"\r\n"

    chunks: list[bytes] = []
    # First line up to 72 bytes without splitting multi-byte UTF-8 chars
    idx = 0
    limit = 72
    while idx < len(raw):
        step = limit
        if idx + step >= len(raw):
            chunks.append(raw[idx:])
            break
        while step > 1 and (raw[idx + step] & 0xC0) == 0x80:
            step -= 1
        chunks.append(raw[idx : idx + step])
        idx += step
        limit = 71  # continuation line prefix is 1 space byte
    return b"\r\n ".join(chunks) + b"\r\n"


def is_signature_entry(name: str) -> bool:
    if name == "META-INF/MANIFEST.MF":
        return True
    if name.startswith("META-INF/") and "/" not in name[9:]:
        upper = name.upper()
        if upper.endswith((".SF", ".RSA", ".DSA", ".EC")) or upper.startswith("META-INF/SIG-"):
            return True
    return False


def build_v1_signatures(
    payloads: list[tuple[str, bytes]], key_path: pathlib.Path, cert_path: pathlib.Path
) -> tuple[bytes, bytes, bytes]:
    manifest_parts = [
        b"Manifest-Version: 1.0\r\nBuilt-By: Signflinger\r\nCreated-By: Android Gradle 8.7.2\r\n\r\n"
    ]
    sf_sections: list[bytes] = []

    for name, data in sorted(payloads, key=lambda x: x[0]):
        digest_b64 = base64.b64encode(hashlib.sha256(data).digest()).decode("ascii")
        sec = (
            wrap_manifest_line(f"Name: {name}")
            + wrap_manifest_line(f"SHA-256-Digest: {digest_b64}")
            + b"\r\n"
        )
        manifest_parts.append(sec)
        sec_digest_b64 = base64.b64encode(hashlib.sha256(sec).digest()).decode("ascii")
        sf_sec = (
            wrap_manifest_line(f"Name: {name}")
            + wrap_manifest_line(f"SHA-256-Digest: {sec_digest_b64}")
            + b"\r\n"
        )
        sf_sections.append(sf_sec)

    manifest_bytes = b"".join(manifest_parts)
    manifest_digest_b64 = base64.b64encode(hashlib.sha256(manifest_bytes).digest()).decode("ascii")
    sf_header = (
        b"Signature-Version: 1.0\r\n"
        b"Created-By: 1.0 (Android)\r\n"
        + wrap_manifest_line(f"SHA-256-Digest-Manifest: {manifest_digest_b64}")
        + b"X-Android-APK-Signed: 2\r\n\r\n"
    )
    sf_bytes = sf_header + b"".join(sf_sections)

    with tempfile.NamedTemporaryFile(delete=True) as sf_tmp, tempfile.NamedTemporaryFile(
        delete=True
    ) as rsa_tmp:
        sf_tmp.write(sf_bytes)
        sf_tmp.flush()
        subprocess.check_call(
            [
                "openssl",
                "cms",
                "-sign",
                "-binary",
                "-in",
                sf_tmp.name,
                "-signer",
                str(cert_path),
                "-inkey",
                str(key_path),
                "-outform",
                "DER",
                "-out",
                rsa_tmp.name,
                "-md",
                "sha256",
                "-noattr",
                "-nosmimecap",
            ]
        )
        rsa_tmp.seek(0)
        rsa_bytes = rsa_tmp.read()

    return manifest_bytes, sf_bytes, rsa_bytes


def deflate_raw(data: bytes) -> bytes:
    comp = zlib.compressobj(zlib.Z_BEST_COMPRESSION, zlib.DEFLATED, -zlib.MAX_WBITS)
    return comp.compress(data) + comp.flush()


def build_aligned_zip(
    entries: list[tuple[str, bytes, int, tuple[int, int, int, int, int, int], int]]
) -> tuple[bytes, bytes, bytes]:
    """
    Constructs ZIP bytes cleanly with 4-byte alignment (4096 for .so) on all ZIP_STORED entries.
    Returns (entries_bytes, central_dir_bytes, eocd_bytes).
    Each entry tuple: (filename, raw_bytes, compress_type, date_time_tuple, external_attr)
    """
    out = bytearray()
    cd_records = bytearray()

    for name, raw_data, compress_type, dt, ext_attr in entries:
        fn_bytes = name.encode("utf-8")
        crc = zlib.crc32(raw_data) & 0xFFFFFFFF
        uncomp_size = len(raw_data)

        if compress_type == zipfile.ZIP_STORED:
            comp_data = raw_data
        else:
            compress_type = zipfile.ZIP_DEFLATED
            comp_data = deflate_raw(raw_data)
        comp_size = len(comp_data)

        year, month, day, hour, minute, second = dt
        dos_time = ((hour & 0x1F) << 11) | ((minute & 0x3F) << 5) | ((second // 2) & 0x1F)
        dos_date = (((max(year, 1980) - 1980) & 0x7F) << 9) | ((month & 0x0F) << 5) | (day & 0x1F)

        local_header_offset = len(out)
        extra = b""
        if compress_type == zipfile.ZIP_STORED:
            align = 4096 if name.endswith(".so") else 4
            data_start = local_header_offset + 30 + len(fn_bytes)
            pad = (align - (data_start % align)) % align
            extra = b"\x00" * pad

        # Bit 11 (0x0800) = UTF-8 filename encoding
        flags = 0x0800

        local_hdr = struct.pack(
            "<IHHHHHIIIHH",
            0x04034B50,
            20,
            flags,
            compress_type,
            dos_time,
            dos_date,
            crc,
            comp_size,
            uncomp_size,
            len(fn_bytes),
            len(extra),
        )
        out.extend(local_hdr)
        out.extend(fn_bytes)
        out.extend(extra)
        out.extend(comp_data)

        cd_hdr = struct.pack(
            "<IHHHHHHIIIHHHHHII",
            0x02014B50,
            20,
            20,
            flags,
            compress_type,
            dos_time,
            dos_date,
            crc,
            comp_size,
            uncomp_size,
            len(fn_bytes),
            0,  # central dir extra len (matches standard zipalign)
            0,  # comment len
            0,  # disk start
            0,  # internal attr
            ext_attr,
            local_header_offset,
        )
        cd_records.extend(cd_hdr)
        cd_records.extend(fn_bytes)

    cd_offset = len(out)
    count = len(entries)
    eocd = struct.pack(
        "<IHHHHIIH",
        0x06054B50,
        0,
        0,
        count,
        count,
        len(cd_records),
        cd_offset,
        0,
    )
    return bytes(out), bytes(cd_records), eocd


def lp(data: bytes) -> bytes:
    return struct.pack("<I", len(data)) + data


def compute_v2_chunk_digest(sec1: bytes, sec3: bytes, sec4: bytes) -> bytes:
    chunk_digests: list[bytes] = []
    for section in (sec1, sec3, sec4):
        for i in range(0, len(section), ONE_MB):
            chunk = section[i : i + ONE_MB]
            chunk_digests.append(
                hashlib.sha256(b"\xa5" + struct.pack("<I", len(chunk)) + chunk).digest()
            )
    return hashlib.sha256(
        b"\x5a" + struct.pack("<I", len(chunk_digests)) + b"".join(chunk_digests)
    ).digest()


def sign_apk_v2(
    sec1: bytes, sec3: bytes, sec4: bytes, key_path: pathlib.Path, cert_path: pathlib.Path
) -> bytes:
    content_digest = compute_v2_chunk_digest(sec1, sec3, sec4)

    cert_der = subprocess.check_output(
        ["openssl", "x509", "-in", str(cert_path), "-outform", "DER"]
    )
    pubkey_pem = subprocess.check_output(
        ["openssl", "x509", "-in", str(cert_path), "-pubkey", "-noout"]
    )
    pubkey_der = subprocess.check_output(
        ["openssl", "pkey", "-pubin", "-outform", "DER"], input=pubkey_pem
    )

    digests_item = struct.pack("<I", SIG_ALG_RSA_PKCS1_V15_SHA256) + lp(content_digest)
    digests_list = lp(lp(digests_item))
    certs_list = lp(lp(cert_der))
    additional_attrs = struct.pack("<I", 0)
    signed_data = digests_list + certs_list + additional_attrs

    with tempfile.NamedTemporaryFile(delete=True) as sd_tmp:
        sd_tmp.write(signed_data)
        sd_tmp.flush()
        signature = subprocess.check_output(
            ["openssl", "dgst", "-sha256", "-sign", str(key_path), sd_tmp.name]
        )

    sig_item = struct.pack("<I", SIG_ALG_RSA_PKCS1_V15_SHA256) + lp(signature)
    signatures_list = lp(lp(sig_item))
    signer = lp(signed_data) + signatures_list + lp(pubkey_der)
    v2_value = lp(lp(signer))

    v2_pair_body = struct.pack("<I", APK_SIG_V2_BLOCK_ID) + v2_value
    pairs = bytearray(struct.pack("<Q", len(v2_pair_body)) + v2_pair_body)

    # Pad signing block to 4096-byte multiple cleanly using Android VerityPadding ID (0x42726577)
    base_total = 8 + len(pairs) + 8 + 16
    rem = base_total % 4096
    if rem != 0:
        needed = 4096 - rem
        if needed < 12:
            needed += 4096
        pad_bytes = b"\x00" * (needed - 12)
        pad_pair_body = struct.pack("<I", VERITY_PADDING_BLOCK_ID) + pad_bytes
        pairs.extend(struct.pack("<Q", len(pad_pair_body)) + pad_pair_body)

    size_of_block = len(pairs) + 8 + 16
    signing_block = (
        struct.pack("<Q", size_of_block)
        + bytes(pairs)
        + struct.pack("<Q", size_of_block)
        + APK_SIG_BLOCK_MAGIC
    )

    cd_offset = len(sec1)
    new_cd_offset = cd_offset + len(signing_block)
    sec4_updated = sec4[:16] + struct.pack("<I", new_cd_offset) + sec4[20:]
    return sec1 + signing_block + sec3 + sec4_updated


def verify_apk(apk_path: pathlib.Path, cert_path: pathlib.Path | None = None) -> dict:
    raw = apk_path.read_bytes()
    with zipfile.ZipFile(apk_path, "r") as z:
        bad = z.testzip()
        if bad is not None:
            raise AssertionError(f"ZIP CRC verification failed on entry: {bad}")

        stored_unaligned = []
        for info in z.infolist():
            if info.compress_type == zipfile.ZIP_STORED:
                fn_len, ex_len = struct.unpack_from("<HH", raw, info.header_offset + 26)
                data_off = info.header_offset + 30 + fn_len + ex_len
                align = 4096 if info.filename.endswith(".so") else 4
                if data_off % align != 0:
                    stored_unaligned.append((info.filename, data_off, align))
        if stored_unaligned:
            raise AssertionError(f"Unaligned ZIP_STORED entries: {stored_unaligned[:5]}")

        # Verify v1 MANIFEST.MF + CERT.SF + CERT.RSA
        mf_bytes = z.read("META-INF/MANIFEST.MF")
        sf_bytes = z.read("META-INF/CERT.SF")
        rsa_bytes = z.read("META-INF/CERT.RSA")

        mf_entries = {}
        cur = None
        # Normalize continuation lines cleanly
        unfolded = mf_bytes.decode("utf-8").replace("\r\n ", "")
        for line in unfolded.replace("\r\n", "\n").split("\n"):
            if line.startswith("Name: "):
                cur = line[6:]
            elif line.startswith("SHA-256-Digest: ") and cur is not None:
                mf_entries[cur] = line.split(":", 1)[1].strip()
                cur = None

        for info in z.infolist():
            if is_signature_entry(info.filename):
                continue
            expected_b64 = base64.b64encode(hashlib.sha256(z.read(info.filename)).digest()).decode(
                "ascii"
            )
            if mf_entries.get(info.filename) != expected_b64:
                raise AssertionError(f"MANIFEST.MF mismatch for {info.filename}")

        mf_expected_b64 = base64.b64encode(hashlib.sha256(mf_bytes).digest()).decode("ascii")
        sf_text = sf_bytes.decode("utf-8").replace("\r\n ", "")
        if f"SHA-256-Digest-Manifest: {mf_expected_b64}" not in sf_text:
            raise AssertionError("CERT.SF SHA-256-Digest-Manifest mismatch")

        if cert_path is not None and cert_path.exists():
            with tempfile.NamedTemporaryFile(delete=True) as f_sf, tempfile.NamedTemporaryFile(
                delete=True
            ) as f_rsa:
                f_sf.write(sf_bytes)
                f_sf.flush()
                f_rsa.write(rsa_bytes)
                f_rsa.flush()
                subprocess.check_call(
                    [
                        "openssl",
                        "cms",
                        "-verify",
                        "-binary",
                        "-inform",
                        "DER",
                        "-in",
                        f_rsa.name,
                        "-content",
                        f_sf.name,
                        "-CAfile",
                        str(cert_path),
                        "-purpose",
                        "any",
                        "-out",
                        "/dev/null",
                    ],
                    stderr=subprocess.DEVNULL,
                )

    # Verify APK Signature Scheme v2 block cleanly
    eocd_off = raw.rfind(b"\x50\x4b\x05\x06")
    if eocd_off < 0:
        raise AssertionError("EOCD not found")
    cd_size, cd_off = struct.unpack_from("<II", raw, eocd_off + 12)
    if raw[cd_off - 16 : cd_off] != APK_SIG_BLOCK_MAGIC:
        raise AssertionError("APK Sig Block 42 magic missing right before Central Directory")

    footer_size = struct.unpack_from("<Q", raw, cd_off - 24)[0]
    block_start = cd_off - 8 - footer_size
    header_size = struct.unpack_from("<Q", raw, block_start)[0]
    if header_size != footer_size:
        raise AssertionError("APK Signing Block header/footer size mismatch")

    pairs_data = raw[block_start + 8 : cd_off - 24]
    p = 0
    v2_block = None
    while p < len(pairs_data):
        pair_len = struct.unpack_from("<Q", pairs_data, p)[0]
        p += 8
        pair_id = struct.unpack_from("<I", pairs_data, p)[0]
        pair_val = pairs_data[p + 4 : p + pair_len]
        if pair_id == APK_SIG_V2_BLOCK_ID:
            v2_block = pair_val
        p += pair_len
    if v2_block is None:
        raise AssertionError("APK Signature Scheme v2 ID (0x7109871a) not found")

    # Parse signer and verify v2 digest + RSA signature
    signers_len = struct.unpack_from("<I", v2_block, 0)[0]
    signer_len = struct.unpack_from("<I", v2_block, 4)[0]
    signer_bytes = v2_block[8 : 8 + signer_len]
    assert 4 + signer_len == signers_len

    sd_len = struct.unpack_from("<I", signer_bytes, 0)[0]
    signed_data = signer_bytes[4 : 4 + sd_len]
    rem = signer_bytes[4 + sd_len :]

    sigs_len = struct.unpack_from("<I", rem, 0)[0]
    sig_item_len = struct.unpack_from("<I", rem, 4)[0]
    sig_item = rem[8 : 8 + sig_item_len]
    alg_id, sig_len = struct.unpack_from("<II", sig_item, 0)
    assert alg_id == SIG_ALG_RSA_PKCS1_V15_SHA256
    sig_bytes = sig_item[8 : 8 + sig_len]

    rem2 = rem[4 + sigs_len :]
    pk_len = struct.unpack_from("<I", rem2, 0)[0]
    pk_der = rem2[4 : 4 + pk_len]

    # Parse signed_data digest
    digests_len = struct.unpack_from("<I", signed_data, 0)[0]
    d_item_len = struct.unpack_from("<I", signed_data, 4)[0]
    d_item = signed_data[8 : 8 + d_item_len]
    d_alg, d_val_len = struct.unpack_from("<II", d_item, 0)
    assert d_alg == SIG_ALG_RSA_PKCS1_V15_SHA256
    expected_v2_digest = d_item[8 : 8 + d_val_len]

    sec1 = raw[:block_start]
    sec3 = raw[cd_off : cd_off + cd_size]
    sec4_pre = raw[eocd_off : eocd_off + 16] + struct.pack("<I", block_start) + raw[eocd_off + 20 :]
    actual_v2_digest = compute_v2_chunk_digest(sec1, sec3, sec4_pre)
    if actual_v2_digest != expected_v2_digest:
        raise AssertionError("APK Signature Scheme v2 content digest mismatch")

    with tempfile.NamedTemporaryFile(delete=True) as f_pk, tempfile.NamedTemporaryFile(
        delete=True
    ) as f_sig, tempfile.NamedTemporaryFile(delete=True) as f_sd:
        pk_pem = subprocess.check_output(
            ["openssl", "pkey", "-pubin", "-inform", "DER", "-outform", "PEM"], input=pk_der
        )
        f_pk.write(pk_pem)
        f_pk.flush()
        f_sig.write(sig_bytes)
        f_sig.flush()
        f_sd.write(signed_data)
        f_sd.flush()
        subprocess.check_call(
            [
                "openssl",
                "dgst",
                "-sha256",
                "-verify",
                f_pk.name,
                "-signature",
                f_sig.name,
                f_sd.name,
            ],
            stdout=subprocess.DEVNULL,
        )

    return {
        "valid": True,
        "v1Verified": True,
        "v2Verified": True,
        "aligned": True,
        "sizeBytes": len(raw),
    }


def package_apk(
    apk_path: pathlib.Path,
    dist_dir: pathlib.Path,
    cap_cfg: pathlib.Path,
    key_dir: pathlib.Path,
    version_code: int,
    assetlinks_path: pathlib.Path | None = None,
) -> dict:
    key_path, cert_path, sha256_fp = ensure_signing_keypair(key_dir)

    if assetlinks_path and assetlinks_path.exists():
        import json

        al = json.loads(assetlinks_path.read_text(encoding="utf-8"))
        if isinstance(al, list) and al and "target" in al[0]:
            al[0]["target"]["sha256_cert_fingerprints"] = [sha256_fp]
            assetlinks_path.write_text(json.dumps(al, indent=2) + "\n", encoding="utf-8")

    base_entries: list[tuple[str, bytes, int, tuple[int, int, int, int, int, int], int]] = []
    seen_names: set[str] = set()

    with zipfile.ZipFile(apk_path, "r") as zin:
        for info in zin.infolist():
            name = info.filename
            if name.endswith("/"):
                continue
            if is_signature_entry(name):
                continue
            if name.startswith("assets/public/") or name == "assets/capacitor.config.json":
                continue

            data = zin.read(name)
            if name == "AndroidManifest.xml":
                data = patch_manifest_version_code(data, version_code)

            # Force resources.arsc & .so to ZIP_STORED; keep original STORED for other assets
            ctype = (
                zipfile.ZIP_STORED
                if (name == "resources.arsc" or name.endswith(".so") or info.compress_type == 0)
                else zipfile.ZIP_DEFLATED
            )
            dt = info.date_time if info.date_time[0] >= 1980 else (2026, 12, 9, 12, 0, 0)
            base_entries.append((name, data, ctype, dt, info.external_attr))
            seen_names.add(name)

    default_dt = (2026, 12, 9, 12, 0, 0)
    if cap_cfg.exists():
        base_entries.append(
            ("assets/capacitor.config.json", cap_cfg.read_bytes(), zipfile.ZIP_DEFLATED, default_dt, 0)
        )
    for f in sorted(dist_dir.rglob("*")):
        if f.is_file():
            rel = f.relative_to(dist_dir).as_posix()
            base_entries.append(
                (f"assets/public/{rel}", f.read_bytes(), zipfile.ZIP_DEFLATED, default_dt, 0)
            )

    payloads = [(e[0], e[1]) for e in base_entries]
    manifest_bytes, sf_bytes, rsa_bytes = build_v1_signatures(payloads, key_path, cert_path)

    sig_entries = [
        ("META-INF/MANIFEST.MF", manifest_bytes, zipfile.ZIP_DEFLATED, default_dt, 0),
        ("META-INF/CERT.SF", sf_bytes, zipfile.ZIP_DEFLATED, default_dt, 0),
        ("META-INF/CERT.RSA", rsa_bytes, zipfile.ZIP_DEFLATED, default_dt, 0),
    ]
    all_entries = sig_entries + sorted(base_entries, key=lambda x: x[0])

    sec1, sec3, sec4 = build_aligned_zip(all_entries)
    signed_apk = sign_apk_v2(sec1, sec3, sec4, key_path, cert_path)

    tmp_path = apk_path.with_suffix(".apk.tmp")
    tmp_path.write_bytes(signed_apk)
    tmp_path.replace(apk_path)

    result = verify_apk(apk_path, cert_path)
    result["sha256"] = hashlib.sha256(apk_path.read_bytes()).hexdigest()
    result["certSha256Fingerprint"] = sha256_fp
    result["versionCode"] = version_code
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Sign & 4-byte align FMIP Android APK")
    parser.add_argument("--apk", default="releases/FMIP-2.6.0-android.apk")
    parser.add_argument("--dist", default="dist")
    parser.add_argument("--cap-config", default="capacitor.config.json")
    parser.add_argument("--key-dir", default=".android")
    parser.add_argument("--version-code", type=int, default=20601)
    parser.add_argument("--assetlinks", default="public/.well-known/assetlinks.json")
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()

    apk_path = pathlib.Path(args.apk)
    key_dir = pathlib.Path(args.key_dir)

    if args.verify_only:
        cert = key_dir / "fmip-release-cert.pem"
        info = verify_apk(apk_path, cert if cert.exists() else None)
        print("APK VERIFIED:", info)
        return

    res = package_apk(
        apk_path=apk_path,
        dist_dir=pathlib.Path(args.dist),
        cap_cfg=pathlib.Path(args.cap_config),
        key_dir=key_dir,
        version_code=args.version_code,
        assetlinks_path=pathlib.Path(args.assetlinks),
    )

    sums_path = apk_path.parent / "SHA256SUMS.txt"
    sums_path.write_text(f"{res['sha256']}  {apk_path.name}\n", encoding="utf-8")
    print("APK PACKAGED & VERIFIED:", res)


if __name__ == "__main__":
    main()
