#!/bin/sh
# Called by the explicit Mac setup sheet. Password comes from a private pipe.
set -eu
umask 077
[ "$#" -eq 2 ] || exit 2
address=$1
destination=$2
case "$address" in *[!0-9.]*|'') exit 2 ;; esac
case "$destination" in /*) ;; *) exit 2 ;; esac
# Mirror RemoteEndpoint's canonical private IPv4 rule before using the address in a certificate.
LC_ALL=C awk -v ip="$address" 'BEGIN {
    if (split(ip, a, ".") != 4) exit 1
    for (i=1; i<=4; i++) if (a[i] !~ /^(0|[1-9][0-9]?[0-9]?)$/ || a[i]+0 > 255) exit 1
    exit !(a[1]==10 || (a[1]==172 && a[2]>=16 && a[2]<=31) || (a[1]==192 && a[2]==168))
}' || exit 2
work=$(mktemp -d "${TMPDIR:-/tmp}/tihulu-camera-tls.XXXXXXXX")
created=no
complete=no
finish() {
    rm -rf "$work"
    if [ "$created" = yes ] && [ "$complete" = no ]; then
        rm -f "$destination/Mac-Identity.p12" "$destination/Camera-Root.cer"
        rmdir "$destination"
    fi
}
trap finish EXIT
trap 'exit 1' HUP INT TERM
mkdir "$destination"
created=yes
cd "$work"
cat > tls.cnf <<CFG
[req]
prompt = no
distinguished_name = root_name
[root_name]
CN = Tihulu Camera Root $address $(/usr/bin/openssl rand -hex 4)
[root]
basicConstraints = critical,CA:TRUE,pathlen:0
keyUsage = critical,keyCertSign
subjectKeyIdentifier = hash
[server]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = IP:127.0.0.1,IP:$address
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
CFG
/usr/bin/openssl req -new -x509 -newkey rsa:2048 -nodes -sha256 -days 90 -config tls.cnf -extensions root -keyout root.key -out root.pem
/usr/bin/openssl req -new -newkey rsa:2048 -nodes -sha256 -config tls.cnf -subj "/CN=Tihulu Webcam $address" -keyout server.key -out server.req
/usr/bin/openssl x509 -req -in server.req -CA root.pem -CAkey root.key -CAcreateserial -sha256 -days 89 -extfile tls.cnf -extensions server -out server.pem
rm root.key
/usr/bin/openssl verify -purpose sslserver -CAfile root.pem server.pem
# This portable PKCS#12 encoding supports Keychain Access on the minimum macOS.
# Only the password-encrypted server identity and the public CA leave the temp folder.
/usr/bin/openssl pkcs12 -export -inkey server.key -in server.pem -name "Tihulu Webcam $address" -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES -macalg sha1 -passout stdin -out "$destination/Mac-Identity.p12"
/usr/bin/openssl x509 -in root.pem -outform DER -out "$destination/Camera-Root.cer"
complete=yes
