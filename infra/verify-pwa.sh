#!/bin/sh
set -eu
# Trust only inside this disposable validation container, never on the host.
cp /certs/root.crt /usr/local/share/ca-certificates/fitnourish-demo.crt
update-ca-certificates >/dev/null
echo 'Container CA trust installed'
export HOME=/tmp/fitnourish-pwa
mkdir -p "$HOME/.pki/nssdb" /evidence
timeout 20s certutil -N -d "sql:$HOME/.pki/nssdb" --empty-password
echo 'Container NSS database created'
timeout 20s certutil -A -d "sql:$HOME/.pki/nssdb" -n FitNourish-demo -t 'C,,' -i /certs/root.crt
echo 'Starting isolated headed Chrome'
exec xvfb-run -a -s '-screen 0 1600x1000x24' node verify-pwa.mjs
