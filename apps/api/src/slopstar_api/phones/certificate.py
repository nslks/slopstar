"""Create the certificate of the page for phones with OpenSSL.

No authority vouches for it, so each phone shows a warning once.
"""

import ipaddress
import subprocess
from pathlib import Path


def create_certificate(folder: Path, host: str) -> tuple[Path, Path]:
    """Reuse the certificate of this address, so phones warn once and not after every start."""
    try:
        name = f"IP:{ipaddress.ip_address(host)}"
    except ValueError:
        name = f"DNS:{host}"
    folder.mkdir(parents=True, exist_ok=True)
    key, certificate = folder / "key.pem", folder / "certificate.pem"
    used = folder / "name"
    month = str(30 * 24 * 60 * 60)
    check = ["openssl", "x509", "-checkend", month, "-noout", "-in", str(certificate)]
    known = used.exists() and used.read_text() == name
    if known and subprocess.run(check, capture_output=True).returncode == 0:
        return key, certificate
    command = ["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256"]
    command += ["-nodes", "-days", "397", "-subj", "/CN=SlopStar", "-keyout", str(key)]
    command += ["-out", str(certificate), "-addext", f"subjectAltName={name}"]
    command += ["-addext", "extendedKeyUsage=serverAuth"]
    subprocess.run(command, check=True, capture_output=True)
    key.chmod(0o600)
    used.write_text(name)
    return key, certificate
