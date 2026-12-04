#!/bin/sh
set -eu
umask 077
resource=$(cd "$(dirname "$0")/../Resources" && pwd)/prepare-webcam-lan.sh
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
mkdir "$dir/temp"
export TMPDIR="$dir/temp"
dest="$dir/Camera identity and public root"
password='local-only fixture password'
generate() { printf '%s\n' "$password" | sh "$resource" "$1" "$dest" 2>"$dir/diagnostic"; }
for invalid in 127.0.0.1 203.0.113.4 192.168.01.2 192.168.256.3 172.32.0.2 '192.168.1.1,IP:1.1.1.1'; do
    if generate "$invalid"; then exit 1; fi
    [ ! -e "$dest" ]
done
if sh "$resource" 10.0.0.8 "$dest" </dev/null >"$dir/partial-failure" 2>&1; then exit 1; fi
[ ! -e "$dest" ]
[ -z "$(ls -A "$TMPDIR")" ]
generate 192.168.1.23
[ "$(ls -A "$dest" | wc -l)" -eq 2 ]
[ -z "$(ls -A "$TMPDIR")" ]
/usr/bin/openssl x509 -inform DER -in "$dest/Camera-Root.cer" -out "$dir/root.pem"
/usr/bin/openssl pkcs12 -in "$dest/Mac-Identity.p12" -passin "pass:$password" -clcerts -nokeys -out "$dir/server.pem"
/usr/bin/openssl verify -purpose sslserver -CAfile "$dir/root.pem" "$dir/server.pem"
# Inspect the actual leaf, including its full SAN list, on both OpenSSL and LibreSSL.
san=$(/usr/bin/openssl x509 -in "$dir/server.pem" -noout -text | awk '/Subject Alternative Name/{getline; sub(/^[[:space:]]+/,""); print; exit}')
[ "$san" = 'IP Address:127.0.0.1, IP Address:192.168.1.23' ]
/usr/bin/openssl pkcs12 -in "$dest/Mac-Identity.p12" -passin "pass:$password" -nocerts -nodes -out "$dir/key.pem"
/usr/bin/openssl x509 -in "$dir/server.pem" -noout -pubkey > "$dir/leaf-public.pem"
/usr/bin/openssl pkey -in "$dir/key.pem" -pubout > "$dir/p12-public.pem"
cmp "$dir/leaf-public.pem" "$dir/p12-public.pem"
if /usr/bin/openssl pkcs12 -in "$dest/Mac-Identity.p12" -passin pass:incorrect -noout 2>/dev/null; then exit 1; fi
python3 - "$dir" <<'PYTLS'
import pathlib
import queue
import re
import socket
import ssl
import sys
import threading

directory = pathlib.Path(sys.argv[1])
result_dir = directory / "Camera identity and public root"
assert (result_dir.stat().st_mode & 0o077) == 0
assert all((f.stat().st_mode & 0o077) == 0 for f in result_dir.iterdir())
assert len(re.findall(rb"-----BEGIN (?:RSA )?PRIVATE KEY-----", (directory / "key.pem").read_bytes())) == 1
server = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
server.load_cert_chain(directory / "server.pem", directory / "key.pem")

def handshake(address, trust_root):
    client = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    if trust_root:
        client.load_verify_locations(cafile=str(directory / "root.pem"))
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        listener.settimeout(5)
        outcome = queue.Queue()
        def serve():
            try:
                conn, _ = listener.accept()
                with conn, server.wrap_socket(conn, server_side=True) as tls:
                    tls.sendall(b"ok")
                outcome.put(True)
            except ssl.SSLError:
                outcome.put(False)
        worker = threading.Thread(target=serve, daemon=True)
        worker.start()
        with socket.create_connection(listener.getsockname(), timeout=5) as conn:
            try:
                with client.wrap_socket(conn, server_hostname=address) as tls:
                    accepted = tls.recv(2) == b"ok"
            except ssl.SSLCertVerificationError:
                accepted = False
        worker.join(5)
        assert outcome.get(timeout=1) == accepted
        return accepted

assert handshake("127.0.0.1", True)
assert handshake("192.168.1.23", True)
assert not handshake("192.168.1.24", True)
assert not handshake("192.168.1.23", False)
print("TLS client accepted both trusted IP names and refused a wrong IP and an unknown issuer.")
PYTLS
oldsum=$(cksum "$dest/Camera-Root.cer")
if generate 10.0.0.8; then exit 1; fi
[ "$(cksum "$dest/Camera-Root.cer")" = "$oldsum" ]
[ -z "$(ls -A "$TMPDIR")" ]
echo "Camera LAN certificate generation, private address validation, import password, key matching, exact SANs, no overwrite and cleanup passed."
