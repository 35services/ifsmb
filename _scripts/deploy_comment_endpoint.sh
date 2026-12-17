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
mapfile -t PLAN < "$WORK/plan"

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
