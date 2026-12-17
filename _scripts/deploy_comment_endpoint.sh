#!/usr/bin/env bash
# Uploads the comment endpoint (_server/comment/) to the webspace via FTP over explicit TLS (FTPES, port 21) with lftp.
# Used by .github/workflows/comment-deploy.yml; explained in COMMENTS.md ("Version prüfen und hochladen").
#
#   FTP_HOST=… FTP_USER=… FTP_PASSWORD=… FTP_PATH=/www/formsubmit/ _scripts/deploy_comment_endpoint.sh [--dry-run]
#
# - Which files: _scripts/check_comment_backend.rb --upload-plan (same file list and hashes as the check; only files
#   whose hash on the webspace differs). Never config.php, never anything in data/ except data/.htaccess, no mirror,
#   nothing is deleted. mailtest.php only if it is already on the webspace.
# - Atomic: every file goes to data/<name>.upload (data/ is closed by .htaccess, the temporary file is never served) and is
#   then renamed onto its place – a half-uploaded index.php never answers requests. index.php comes last.
#   If the server refuses to rename onto an existing file, the old file is deleted first (short gap: 404, never a
#   broken script); the log says so.
# - --dry-run: connects, checks that config.php and data/ are there, lists the folder and shows the plan; changes nothing.
# - Credentials only from the environment: the password goes to lftp via LFTP_PASSWORD (--env-password), commands are
#   piped on stdin and never printed. FTP_PORT (default 21) only for local tests.
set -euo pipefail
set +x # never trace: the commands below contain the user name

DRY_RUN=false
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=true

for v in FTP_HOST FTP_USER FTP_PASSWORD FTP_PATH; do
  if [[ -z "${!v:-}" ]]; then
    echo "Fehlt: $v (Repository-Secret bzw. Umgebungsvariable)" >&2
    exit 2
  fi
done
case "$FTP_USER$FTP_PATH" in
  *'"'* | *$'\n'*) echo "FTP_USER/FTP_PATH dürfen keine Anführungszeichen oder Zeilenumbrüche enthalten" >&2; exit 2 ;;
esac
# shellcheck disable=SC2153 # FTP_PASSWORD comes from the environment (checked above)
export LFTP_PASSWORD="$FTP_PASSWORD"
PORT="${FTP_PORT:-21}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
UPLOAD="$WORK/upload"

# Some servers send only their own certificate without the intermediates (here: Let's Encrypt YR1 → Root YR, cross-signed
# by ISRG Root X1). Browsers fetch the missing ones from the certificate's "CA Issuers" address (AIA), lftp/GnuTLS does
# not – it fails with "The certificate issuer is unknown". So: fetch the chain the same way, verify it with openssl
# against the system's root certificates and the host name, and only then hand the intermediates to lftp as extra trust
# (ssl:ca-file = system roots + verified intermediates). A forged answer to the plain-http AIA download fails `openssl
# verify` and is not used; certificate and host name checks in lftp stay on.
CA_FILE=""
prepare_ca() {
  local roots="" leaf="$WORK/tls-leaf.pem" extra="$WORK/tls-extra.pem" cur url i
  for f in /etc/ssl/certs/ca-certificates.crt /etc/ssl/cert.pem; do [[ -s "$f" ]] && { roots="$f"; break; }; done
  [[ -n "$roots" ]] || { echo "  (keine System-Stammzertifikate gefunden – lftp prüft mit seinen Standards)"; return 0; }
  if ! openssl s_client -connect "$FTP_HOST:$PORT" -starttls ftp </dev/null 2>/dev/null | openssl x509 -out "$leaf" 2>/dev/null; then
    echo "  (Zertifikat nicht abrufbar – lftp prüft mit seinen Standards)"; return 0
  fi
  echo "  Zertifikat: $(openssl x509 -in "$leaf" -noout -subject -nameopt multiline | sed -n 's/ *commonName *= *//p'), gültig bis $(openssl x509 -in "$leaf" -noout -enddate | cut -d= -f2)"
  if ! openssl x509 -in "$leaf" -noout -checkhost "$FTP_HOST" | grep -q "does match"; then
    echo "  ✗ Das Zertifikat gilt nicht für FTP_HOST. Es gilt für: $(openssl x509 -in "$leaf" -noout -ext subjectAltName | tail -n +2 | tr -d ' ')" >&2
    echo "    → Secret FTP_HOST auf einen dieser Namen setzen (gleicher Server, gleiche Zugangsdaten)." >&2
    exit 3
  fi
  if openssl verify -CAfile "$roots" "$leaf" >/dev/null 2>&1; then
    echo "  Zertifikatskette vollständig ✓"; return 0
  fi
  : > "$extra"; cur="$leaf"
  for i in 1 2 3 4; do
    url=$(openssl x509 -in "$cur" -noout -ext authorityInfoAccess 2>/dev/null | sed -n 's/.*CA Issuers - URI:\(http[^ ]*\).*/\1/p' | head -1)
    [[ -n "$url" ]] || break
    curl -fsS --max-time 20 "$url" -o "$WORK/tls-$i.der" || break
    openssl x509 -inform DER -in "$WORK/tls-$i.der" -out "$WORK/tls-$i.pem" 2>/dev/null \
      || openssl x509 -in "$WORK/tls-$i.der" -out "$WORK/tls-$i.pem" 2>/dev/null || break
    cat "$WORK/tls-$i.pem" >> "$extra"; cur="$WORK/tls-$i.pem"
    openssl verify -CAfile "$roots" -untrusted "$extra" "$leaf" >/dev/null 2>&1 && break
  done
  if openssl verify -CAfile "$roots" -untrusted "$extra" -verify_hostname "$FTP_HOST" "$leaf" >/dev/null 2>&1; then
    CA_FILE="$WORK/tls-ca.pem"; cat "$roots" "$extra" > "$CA_FILE"
    echo "  Server schickt keine Zwischenzertifikate – $(grep -c 'BEGIN CERTIFICATE' "$extra") über die Adresse im Zertifikat geholt und geprüft ✓"
  else
    echo "  ✗ Zertifikatskette auch mit nachgeladenen Zwischenzertifikaten nicht gültig – lftp wird abbrechen." >&2
  fi
}

# Runs lftp commands (stdin) on the server, inside FTP_PATH. TLS is mandatory for control and data connection, the
# certificate must be valid for the host name. Errors stop the script (cmd:fail-exit).
lftp_run() {
  {
    cat <<EOF
set cmd:fail-exit true
set ftp:ssl-force true
set ftp:ssl-protect-data true
set ftp:ssl-allow true
set ssl:verify-certificate true
set ssl:check-hostname true
${CA_FILE:+set ssl:ca-file "$CA_FILE"}
set ftp:passive-mode true
set net:timeout 30
set net:max-retries 3
set net:reconnect-interval-base 5
set xfer:clobber true
open --env-password -u "$FTP_USER" -p $PORT "$FTP_HOST"
cd "$FTP_PATH"
EOF
    cat
  } | lftp
}

echo "▶ Upload-Ordner erzeugen und mit dem Webspace vergleichen"
ruby "$ROOT/_scripts/check_comment_backend.rb" --upload-plan "$UPLOAD" > "$WORK/plan"
# No mapfile: must also run with bash 3.2 (macOS) for local tests
PLAN=()
while IFS= read -r line; do if [[ -n "$line" ]]; then PLAN+=("$line"); fi; done < "$WORK/plan"

echo "▶ Zertifikat des Servers prüfen"
prepare_ca

echo "▶ Verbinden (FTP mit TLS) und Ordner prüfen"
# config.php and data/ are set up by hand once (README, "Einrichten"); without them this is not an update.
listing=$(lftp_run <<'EOF'
cls -1aF
EOF
)
grep -qx 'config.php' <<<"$listing" || { echo "✗ config.php fehlt im Zielordner – erst von Hand einrichten (_server/comment/README.md, Abschnitt Einrichten)" >&2; exit 1; }
grep -qx 'data/\?' <<<"$listing" || { echo "✗ data/ fehlt im Zielordner – einmal index.php aufrufen lassen bzw. von Hand einrichten (README)" >&2; exit 1; }
echo "  Zielordner gefunden, config.php und data/ vorhanden ✓"
echo "  Dateien im Zielordner: $(grep -v '^data/\?$' <<<"$listing" | tr '\n' ' ')"

if [[ ${#PLAN[@]} -eq 0 ]]; then
  echo "✓ Nichts hochzuladen – der Webspace ist auf dem Stand des Repositorys."
  exit 0
fi

if $DRY_RUN; then
  echo "Probelauf – würde hochladen (in dieser Reihenfolge, je über data/<datei>.upload und Umbenennen):"
  for f in "${PLAN[@]}"; do echo "  $f ($(wc -c < "$UPLOAD/$f" | tr -d ' ') Bytes)"; done
  echo "Probelauf: nichts geändert."
  exit 0
fi

for f in "${PLAN[@]}"; do
  case "$f" in
    index.php | mailtest.php | data/.htaccess) ;;
    *) echo "✗ unerwartete Datei im Plan: $f" >&2; exit 1 ;;
  esac
  tmp="data/$(basename "$f").upload"
  echo "▶ $f hochladen"
  lftp_run <<EOF
put "$UPLOAD/$f" -o "$tmp"
EOF
  if ! lftp_run >/dev/null 2>&1 <<EOF
mv "$tmp" "$f"
EOF
  then
    echo "::warning::Server überschreibt beim Umbenennen nicht – $f wird kurz gelöscht und ersetzt"
    lftp_run <<EOF
rm -f "$f"
mv "$tmp" "$f"
EOF
  fi
  echo "  $f ✓"
done
echo "✓ Hochgeladen: ${PLAN[*]}"
