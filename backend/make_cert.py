"""Make cert.pem and key.pem for HTTPS. Usage: python make_cert.py YOUR-IP"""
import ipaddress
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

if len(sys.argv) != 2:
    sys.exit("Usage: python make_cert.py YOUR-IP   (find it with ipconfig)")

addresses = [ipaddress.ip_address(sys.argv[1]), ipaddress.ip_address("127.0.0.1")]
key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Rounit demo backend")])
now = datetime.now(timezone.utc)
cert = (
    x509.CertificateBuilder()
    .subject_name(name)
    .issuer_name(name)
    .public_key(key.public_key())
    .serial_number(x509.random_serial_number())
    .not_valid_before(now - timedelta(days=1))
    .not_valid_after(now + timedelta(days=90))
    .add_extension(x509.SubjectAlternativeName(
        [x509.DNSName("localhost")] + [x509.IPAddress(a) for a in addresses]), critical=False)
    .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
    .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
    .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), critical=False)
    .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(key.public_key()), critical=False)
    .sign(key, hashes.SHA256())
)

here = Path(__file__).parent
(here / "cert.pem").write_bytes(cert.public_bytes(serialization.Encoding.PEM))
(here / "key.pem").write_bytes(key.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
print("Wrote cert.pem and key.pem (valid 90 days). Never share key.pem.")
