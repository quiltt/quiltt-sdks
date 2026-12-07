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

openssl req -x509 -newkey rsa:2048 -nodes -days 30 \
  -keyout ca-key.pem -out ca.pem \
  -subj "/CN=Quiltt Capacitor E2E Fixture CA" \
  -addext "basicConstraints=critical,CA:TRUE" \
  -addext "keyUsage=critical,keyCertSign,cRLSign"

openssl req -newkey rsa:2048 -nodes \
  -keyout key.pem -out cert.csr \
  -subj "/CN=fixture.quiltt.app"

# iOS rejects server certificates without a SAN and serverAuth usage, or valid
# for more than 825 days.
cat > cert.ext <<'EXT'
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:fixture.quiltt.app
EXT

openssl x509 -req -in cert.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial \
  -days 30 -sha256 -extfile cert.ext -out cert.pem

rm -f cert.csr cert.ext ca.srl
echo "Fixture certificates written to $out"
