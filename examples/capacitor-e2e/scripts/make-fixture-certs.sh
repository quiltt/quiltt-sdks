#!/usr/bin/env bash
# Creates a throwaway CA and a certificate for the fixture Connector host,
# fixture.quiltt.app. The CA is trusted only by the test device (iOS Simulator
# keychain, or the debug build's Android network security config) and is
# generated per run, so nothing secret is committed.
#
# Usage: make-fixture-certs.sh <output-dir>
set -euo pipefail

out="${1:?output directory required}"
mkdir -p "$out"
cd "$out"

# macOS ships LibreSSL as `openssl`; prefer OpenSSL 3 where Homebrew has it.
openssl=openssl
if command -v brew > /dev/null && [ -x "$(brew --prefix openssl@3 2>/dev/null)/bin/openssl" ]; then
  openssl="$(brew --prefix openssl@3)/bin/openssl"
fi
"$openssl" version

cat > ca.ext <<'EXT'
[req]
distinguished_name=dn
x509_extensions=v3_ca
prompt=no
[dn]
CN=Quiltt Capacitor E2E Fixture CA
[v3_ca]
basicConstraints=critical,CA:TRUE
keyUsage=critical,keyCertSign,cRLSign
subjectKeyIdentifier=hash
authorityKeyIdentifier=keyid:always
EXT

"$openssl" req -x509 -newkey rsa:2048 -nodes -days 30 -sha256 \
  -keyout ca-key.pem -out ca.pem -config ca.ext

"$openssl" req -newkey rsa:2048 -nodes \
  -keyout key.pem -out cert.csr \
  -subj "/CN=fixture.quiltt.app"

# iOS rejects server certificates without a SAN and serverAuth usage, or valid
# for more than 825 days.
cat > cert.ext <<'EXT'
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:fixture.quiltt.app
subjectKeyIdentifier=hash
authorityKeyIdentifier=keyid,issuer
EXT

"$openssl" x509 -req -in cert.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial \
  -days 30 -sha256 -extfile cert.ext -out cert.pem

"$openssl" verify -CAfile ca.pem cert.pem
rm -f cert.csr cert.ext ca.ext ca.srl
echo "Fixture certificates written to $out"
