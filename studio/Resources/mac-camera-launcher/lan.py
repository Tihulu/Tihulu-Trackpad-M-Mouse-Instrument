"""Private-network address and TLS preparation for the lightweight browser player."""
import ipaddress
import fcntl
import os
from pathlib import Path
import socket
import subprocess
import tempfile


def private_address(value):
    try:
        address = ipaddress.IPv4Address(value)
    except ipaddress.AddressValueError:
        raise ValueError("Use a private IPv4 address belonging to this Mac.") from None
    networks = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
    if str(address) != value or not any(address in ipaddress.ip_network(net) for net in networks):
        raise ValueError("Use the Mac's private 10.x, 172.16–31.x or 192.168.x address.")
    return value


def find_address():
    candidates = []
    # Selecting a route does not send a packet. Prefer the active network interface.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("192.0.2.1", 9))
            candidates.append(probe.getsockname()[0])
    except OSError:
        pass
    for interface in ("en0", "en1", "en2", "en3"):
        try:
            result = subprocess.run(["/usr/sbin/ipconfig", "getifaddr", interface],
                                    capture_output=True, text=True, timeout=3)
            if result.returncode == 0:
                candidates.append(result.stdout.strip())
        except (OSError, subprocess.TimeoutExpired):
            break
    for candidate in candidates:
        try:
            return private_address(candidate)
        except ValueError:
            pass
    raise ValueError("Connect this Mac to private Wi-Fi or Ethernet, then open the launcher again.")


def openssl(*arguments):
    try:
        return subprocess.run(["openssl", *map(str, arguments)], check=True,
                              capture_output=True, text=True, timeout=45).stdout
    except FileNotFoundError:
        raise ValueError("OpenSSL is required to prepare the private HTTPS connection.") from None
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
        raise ValueError("The local HTTPS certificate could not be prepared. Check OpenSSL and try again.") from None


def prepare_identity(address, directory=None):
    private_address(address)
    directory = Path(directory) if directory else (
        Path.home() / "Library/Application Support/Tihulu Instrument/Local Camera" / address)
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    directory.chmod(0o700)
    with (directory / "identity.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        return prepare_locked_identity(address, directory)


def prepare_locked_identity(address, directory):
    certificate = directory / "server.pem"
    private_key = directory / "server.key"
    root = directory / "Camera-Root.cer"
    root_pem = directory / "root.pem"
    # Reuse the same identity so trusted phones keep working on subsequent launches.
    if all(path.is_file() for path in (certificate, private_key, root, root_pem)):
        try:
            openssl("x509", "-in", certificate, "-checkend", "604800", "-noout")
            openssl("verify", "-purpose", "sslserver", "-CAfile", root_pem, certificate)
            if openssl("x509", "-in", certificate, "-pubkey", "-noout") != openssl("pkey", "-in", private_key, "-pubout"):
                raise ValueError("The local certificate and key need to be recreated.")
            if openssl("x509", "-in", root_pem, "-noout", "-fingerprint", "-sha256") != openssl(
                    "x509", "-inform", "DER", "-in", root, "-noout", "-fingerprint", "-sha256"):
                raise ValueError("The public trust certificate needs to be recreated.")
            private_key.chmod(0o600)
            return certificate, private_key, root
        except ValueError:
            pass
    previous_mask = os.umask(0o077)
    try:
        with tempfile.TemporaryDirectory(dir=directory) as staging:
            stage = Path(staging)
            config = stage / "tls.cnf"
            config.write_text("\n".join([
                "[req]", "prompt = no", "distinguished_name = root_name",
                "[root_name]", "CN = Tihulu Camera Root " + address,
                "[root]", "basicConstraints = critical,CA:TRUE,pathlen:0",
                "keyUsage = critical,keyCertSign", "subjectKeyIdentifier = hash",
                "[server]", "basicConstraints = critical,CA:FALSE",
                "keyUsage = critical,digitalSignature,keyEncipherment",
                "extendedKeyUsage = serverAuth", "subjectAltName = IP:" + address,
                "subjectKeyIdentifier = hash", "authorityKeyIdentifier = keyid", ""]), encoding="ascii")
            openssl("req", "-new", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256",
                    "-days", "365", "-config", config, "-extensions", "root",
                    "-keyout", stage / "root.key", "-out", stage / "root.pem")
            openssl("req", "-new", "-newkey", "rsa:2048", "-nodes", "-sha256", "-config", config,
                    "-subj", "/CN=Tihulu Camera " + address,
                    "-keyout", stage / "server.key", "-out", stage / "server.req")
            openssl("x509", "-req", "-in", stage / "server.req", "-CA", stage / "root.pem",
                    "-CAkey", stage / "root.key", "-CAcreateserial", "-sha256", "-days", "90",
                    "-extfile", config, "-extensions", "server", "-out", stage / "server.pem")
            openssl("verify", "-purpose", "sslserver", "-CAfile", stage / "root.pem", stage / "server.pem")
            openssl("x509", "-in", stage / "root.pem", "-outform", "DER", "-out", stage / "Camera-Root.cer")
            # The root signing key stays in the temporary directory and is removed.
            for name in ("server.key", "server.pem", "root.pem", "Camera-Root.cer"):
                (stage / name).replace(directory / name)
    finally:
        os.umask(previous_mask)
    return certificate, private_key, root
