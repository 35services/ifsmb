<?php
/*
 * Comment endpoint for „💬 Frage oder Kommentar?“ (_includes/comment-button.html, assets/js/comment.js).
 * Runs on any PHP webspace (PHP 8; the code also still runs on 7.3, mail() or a log file for testing); no database, no third-party service.
 * Setup and testing: README.md next to this file; checking mail on the webspace: mailtest.php. Settings (recipient, allowed origins, secret): config.php
 * (copy of config.example.php, never committed).
 *
 * HTTP API: api.yml next to this file (machine-readable, checked by _scripts/check_comment_api.rb), history in CHANGELOG.md.
 * Protocol (both requests cross-origin from the static site, answered with CORS headers for allowed origins only):
 *   GET  comment.php?action=challenge  → {"challenge": "<payload>.<hmac>", "difficulty": n}
 *   GET  comment.php?action=comments&uuid=<page uuid> → {"ok": true, "comments": [...], "version": "…"} (approved ones
 *                                        of a page; comment.js asks on every page view for the count and the list)
 *   GET  comment.php?action=version    → {"ok": true, "version": "<12 hex>"} (no Origin needed): hash of this file, so the
 *                                        site (_plugins/comment_version.rb) and _scripts/check_comment_backend.rb can tell
 *                                        whether the uploaded script is the one from the repository
 *   GET/POST comment.php?action=moderate&page=…&id=…&do=approve|delete&sig=… → small HTML page (link from the mail;
 *                                        GET only shows a button, POST changes something – mail scanners open links)
 *   POST comment.php (form-urlencoded) → {"ok": true} or {"ok": false, "error": "<code>"}
 *
 * Spam protection, all on this server:
 *   - proof of work: the browser finds a nonce so that sha256("<challenge>:<nonce>") starts with `difficulty`
 *     zero bits (about a second of work in a browser, expensive for mass sending)
 *   - the challenge is signed (HMAC) and timed: not before `min_seconds`, not after `max_age`, each one only once
 *   - honeypot field "website" must stay empty, Origin must be allowed, at most `max_links` links in the message
 *   - rate limit per IP: at most `rate_limit` messages per hour; stored as a salted hash, deleted after an hour
 *
 * Public comments: only with the visitor's consent (field publish=1) a comment is stored as
 * data_dir/comments/<page uuid>/<id>.json (name, message, date – never the e-mail address), status "pending".
 * The mail carries signed links to approve or delete it; approved ones are listed by action=comments.
 */
declare(strict_types=1);

// Version of the HTTP API described in api.yml next to this file (semantic versioning; history in CHANGELOG.md there)
const COMMENT_API_VERSION = '2.0.0';

// mailtest.php only needs the functions (smtp_send …): they are declared when the file is compiled, so stop here
if (defined('COMMENT_ENDPOINT_FUNCTIONS_ONLY')) { return; }

$config = require __DIR__ . '/config.php';
$config += [
    'to' => '',              // one address, several separated by commas, or a list (see recipients())
    'from' => '',
    'subject_prefix' => 'Kommentar: ',
    'allowed_origins' => [],
    'secret' => '',
    'data_dir' => __DIR__ . '/data',
    'difficulty' => 16,
    'min_seconds' => 3,
    'max_age' => 7200,
    'rate_limit' => 5,
    'max_links' => 3,
    'transport' => 'mail', // "mail" (PHP mail()) or "log" (append to data_dir/mail.log – for local tests)
    'envelope_from' => true, // pass `from` as envelope sender (sendmail -f) – many hosters require it
    // for transport "smtp": log in to a mail server directly (when the hoster's sendmail does not work)
    'smtp' => [],
    'base_url' => '',        // public address of this script for the links in the mail ('' = from the request)
    'pending_days' => 60,    // unapproved comments are deleted after this many days            // ['host' => 'smtp.example.org', 'port' => 587, 'secure' => 'tls', 'user' => '…', 'pass' => '…', 'timeout' => 15]
];

// `to` in config.php: one address, several separated by commas, or a list → the valid addresses, each once
function recipients($to): array
{
    $out = [];
    foreach (is_array($to) ? $to : explode(',', (string) $to) as $address) {
        $address = trim((string) $address);
        if ($address === '' || filter_var($address, FILTER_VALIDATE_EMAIL) === false) { continue; }
        if (!in_array(strtolower($address), array_map('strtolower', $out), true)) { $out[] = $address; }
    }
    return $out;
}

// Sends one mail over SMTP (secure: "tls" = STARTTLS, "ssl" = implicit TLS, "" = plain, only for tests)
// to one or more recipients (see recipients()): one RCPT TO each; it is sent if at least one is accepted,
// $rejected counts the others. → '' on success, otherwise a short reason (server reply without addresses)
function smtp_send(array $smtp, string $from, $to, string $data, ?int &$rejected = null): string
{
    $rejected = 0;
    $to = recipients($to);
    if (!$to) { return 'no valid recipient'; }
    $smtp += ['host' => '', 'port' => 587, 'secure' => 'tls', 'user' => '', 'pass' => '', 'timeout' => 15, 'helo' => ''];
    if ($smtp['host'] === '') { return 'smtp host missing'; }
    $remote = ($smtp['secure'] === 'ssl' ? 'ssl://' : 'tcp://') . $smtp['host'] . ':' . (int) $smtp['port'];
    $ctx = stream_context_create(['ssl' => ['peer_name' => $smtp['host'], 'verify_peer' => true, 'verify_peer_name' => true]]);
    $fp = @stream_socket_client($remote, $errno, $errstr, (float) $smtp['timeout'], STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) { return "connect $remote: $errstr ($errno)"; }
    stream_set_timeout($fp, (int) $smtp['timeout']);
    $clean = function (string $r) { return trim(preg_replace(['/\S+@\S+/', '/\s+/'], ['…', ' '], $r)); };
    // reads a (multi-line) reply → [code, text]
    $read = function () use ($fp) {
        $text = '';
        while (($line = fgets($fp, 1024)) !== false) {
            $text .= $line;
            if (strlen($line) < 4 || $line[3] !== '-') { break; }
        }
        return [(int) substr($text, 0, 3), $text];
    };
    $cmd = function (string $line, array $ok, string $what) use ($fp, $read, $clean) {
        if ($line !== '') { fwrite($fp, $line . "\r\n"); }
        list($code, $text) = $read();
        return in_array($code, $ok, true) ? '' : "$what: " . ($code ?: 'no reply') . ' ' . $clean($text);
    };
    $helo = $smtp['helo'] !== '' ? $smtp['helo'] : (gethostname() ?: 'localhost');
    $err = $cmd('', [220], 'greeting') ?: $cmd("EHLO $helo", [250], 'EHLO');
    if ($err === '' && $smtp['secure'] === 'tls') {
        $err = $cmd('STARTTLS', [220], 'STARTTLS');
        if ($err === '' && !@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) { $err = 'STARTTLS: handshake failed'; }
        if ($err === '') { $err = $cmd("EHLO $helo", [250], 'EHLO after STARTTLS'); }
    }
    if ($err === '' && $smtp['user'] !== '') {
        $err = $cmd('AUTH PLAIN ' . base64_encode("\0" . $smtp['user'] . "\0" . $smtp['pass']), [235], 'AUTH');
    }
    if ($err === '') { $err = $cmd("MAIL FROM:<$from>", [250], 'MAIL FROM'); }
    if ($err === '') {
        $first = '';
        foreach ($to as $rcpt) {
            $e = $cmd("RCPT TO:<$rcpt>", [250, 251], 'RCPT TO');
            if ($e !== '') { $rejected++; $first = $first ?: $e; }
        }
        if ($rejected === count($to)) { $err = $first; }
    }
    if ($err === '') { $err = $cmd('DATA', [354], 'DATA'); }
    if ($err === '') {
        // CRLF line endings, dot-stuffing (RFC 5321 4.5.2)
        $data = preg_replace('/^\./m', '..', preg_replace('/\r?\n/', "\r\n", $data));
        $err = $cmd($data . "\r\n.", [250], 'message');
    }
    @fwrite($fp, "QUIT\r\n");
    fclose($fp);
    return $err;
}

// Writes a line to data_dir/error.log – only technical details, never the message or addresses
function log_error(array $config, string $what)
{
    $last = strpos($what, 'mail()') === 0 ? error_get_last() : null;
    @file_put_contents($config['data_dir'] . '/error.log', date('c') . ' ' . $what
        . ($last ? ' | ' . preg_replace('/\s+/', ' ', $last['message']) : '')
        . ' | PHP ' . PHP_VERSION . ' | sendmail_path=' . preg_replace('/\S+@\S+/', '…', (string) ini_get('sendmail_path')) . "\n", FILE_APPEND | LOCK_EX);
}

function respond(int $status, array $body)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $code, int $status = 400)
{
    respond($status, ['ok' => false, 'error' => $code]);
}

function b64url(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function b64url_decode(string $s)
{
    return base64_decode(strtr($s, '-_', '+/'), true);
}

function text_length(string $s): int
{
    return function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : strlen($s);
}

// Number of leading zero bits of a binary string
function leading_zero_bits(string $bin): int
{
    $bits = 0;
    foreach (str_split($bin) as $ch) {
        $byte = ord($ch);
        if ($byte === 0) { $bits += 8; continue; }
        for ($mask = 0x80; ($byte & $mask) === 0; $mask >>= 1) { $bits++; }
        break;
    }
    return $bits;
}

// One header line: no line breaks (header injection), trimmed
function header_value(string $s): string
{
    return trim(preg_replace('/[\r\n]+/', ' ', $s) ?? '');
}

function field(string $name, int $max): string
{
    $v = $_POST[$name] ?? '';
    if (!is_string($v)) { fail('invalid'); }
    $v = trim(str_replace("\r\n", "\n", $v));
    if (text_length($v) > $max) { fail('invalid'); }
    return $v;
}

const UUID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/';

function uuid4(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    $h = bin2hex($b);
    return substr($h, 0, 8) . '-' . substr($h, 8, 4) . '-' . substr($h, 12, 4) . '-' . substr($h, 16, 4) . '-' . substr($h, 20);
}

// Public fields of a stored comment (what the site may show)
function public_comment(array $c): array
{
    return ['id' => $c['id'], 'name' => $c['name'], 'message' => $c['message'], 'date' => $c['date']];
}

// Approved comments: [page uuid => [comment, …]] (oldest first), or only those of one page
function approved_comments(array $config, string $only = ''): array
{
    $pages = [];
    foreach (glob($config['data_dir'] . '/comments/' . ($only !== '' ? $only : '*') . '/*.json') ?: [] as $f) {
        $c = json_decode((string) @file_get_contents($f), true);
        if (!is_array($c) || ($c['status'] ?? '') !== 'approved') { continue; }
        $pages[$c['page_uuid']][] = public_comment($c);
    }
    foreach ($pages as &$list) { usort($list, function ($a, $b) { return strcmp($a['date'], $b['date']); }); }
    unset($list);
    ksort($pages);
    return $pages;
}

// Version = first 12 hex digits of SHA-256 over this file (line endings normalised, so an FTP upload in text mode
// gives the same value). The same formula is in _plugins/comment_version.rb and _scripts/check_comment_backend.rb.
function endpoint_version(): string
{
    return substr(hash('sha256', str_replace("\r\n", "\n", (string) file_get_contents(__FILE__))), 0, 12);
}

// Hash (as in endpoint_version) of every file that belongs in the folder; null = missing.
// index.php = this file, mailtest.php is optional (only for checking mail, may be deleted)
function endpoint_files(array $config): array
{
    $hash = function (string $f) {
        return is_file($f) ? substr(hash('sha256', str_replace("\r\n", "\n", (string) file_get_contents($f))), 0, 12) : null;
    };
    return [
        basename(__FILE__) => $hash(__FILE__),
        'mailtest.php' => $hash(__DIR__ . '/mailtest.php'),
        'data/.htaccess' => $hash($config['data_dir'] . '/.htaccess'),
    ];
}

// Settings in config.php that are missing or wrong – names only, never values
function config_problems(array $config): array
{
    $p = [];
    if (!recipients($config['to'])) { $p[] = 'to'; }
    if (filter_var($config['from'], FILTER_VALIDATE_EMAIL) === false) { $p[] = 'from'; }
    if (strlen((string) $config['secret']) < 32) { $p[] = 'secret'; }
    if (!is_array($config['allowed_origins']) || !$config['allowed_origins']) { $p[] = 'allowed_origins'; }
    if (!in_array($config['transport'], ['mail', 'smtp', 'log'], true)) { $p[] = 'transport'; }
    if ($config['transport'] === 'smtp' && empty($config['smtp']['host'])) { $p[] = 'smtp'; }
    foreach (['', '/used', '/rate', '/comments'] as $sub) {
        $d = $config['data_dir'] . $sub;
        if (is_dir($d) && !is_writable($d)) { $p[] = 'data_dir' . $sub . ' (not writable)'; }
    }
    return $p;
}

function moderation_sig(array $config, string $page, string $id, string $do): string
{
    return b64url(hash_hmac('sha256', "moderate:$page:$id:$do", $config['secret'], true));
}

function base_url(array $config): string
{
    if ($config['base_url'] !== '') { return $config['base_url']; }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $path = (string) ($_SERVER['SCRIPT_NAME'] ?? '/');
    if (substr($path, -10) === '/index.php') { $path = substr($path, 0, -9); }
    return ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $path;
}

function moderation_url(array $config, string $page, string $id, string $do): string
{
    return base_url($config) . '?' . http_build_query(['action' => 'moderate', 'page' => $page, 'id' => $id, 'do' => $do,
        'sig' => moderation_sig($config, $page, $id, $do)]);
}

// Small HTML page for the moderation links (German: only the site's editors see it)
function moderation_page(int $status, string $title, string $html)
{
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'");
    header('X-Robots-Tag: noindex');
    echo '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        . '<meta name="robots" content="noindex"><title>' . htmlspecialchars($title) . '</title>'
        . '<style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem}'
        . 'blockquote{white-space:pre-wrap;border-left:4px solid #ccc;margin:1rem 0;padding:.25rem 1rem}'
        . 'button{font:inherit;font-weight:700;padding:.5rem 1.25rem;cursor:pointer}</style>'
        . '<h1>' . htmlspecialchars($title) . '</h1>' . $html;
    exit;
}

$h = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };

// --- what is on the webspace (public, no Origin needed; before the setup checks, so a broken config still answers):
// version of this script, hashes of all files of the folder, and which settings in config.php are missing or wrong
// (only the names, never values) – compared with the repository by _scripts/check_comment_backend.rb ---
if ((string) ($_GET['action'] ?? '') === 'version') {
    respond(200, ['ok' => true, 'api' => COMMENT_API_VERSION, 'version' => endpoint_version(), 'files' => endpoint_files($config),
        'config_problems' => config_problems($config), 'php' => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION]);
}

if ($config['secret'] === '' || strlen($config['secret']) < 32) { fail('server', 500); }
if (!is_dir($config['data_dir']) && !mkdir($config['data_dir'], 0700, true)) { fail('server', 500); }
foreach (['used', 'rate'] as $sub) {
    $dir = $config['data_dir'] . '/' . $sub;
    if (!is_dir($dir) && !mkdir($dir, 0700, true)) { fail('server', 500); }
}
// data_dir may sit inside the web root: keep Apache from serving it (nginx: see README)
if (!is_file($config['data_dir'] . '/.htaccess')) { @file_put_contents($config['data_dir'] . '/.htaccess', "Require all denied\n"); }

$now = time();
$action = (string) ($_GET['action'] ?? '');


// --- moderation links from the mail: GET shows the comment and a button, POST changes it ---
if ($action === 'moderate') {
    $mp = (string) ($_GET['page'] ?? ''); $mid = (string) ($_GET['id'] ?? ''); $do = (string) ($_GET['do'] ?? '');
    $msig = (string) ($_GET['sig'] ?? '');
    if (!preg_match(UUID_RE, $mp) || !preg_match(UUID_RE, $mid) || !in_array($do, ['approve', 'delete'], true)
        || !hash_equals(moderation_sig($config, $mp, $mid, $do), $msig)) {
        moderation_page(403, 'Link ungültig', '<p>Dieser Link ist ungültig oder unvollständig.</p>');
    }
    $file = $config['data_dir'] . "/comments/$mp/$mid.json";
    $c = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    if (!is_array($c)) { moderation_page(404, 'Kommentar nicht gefunden', '<p>Den Kommentar gibt es nicht (mehr) – vielleicht schon gelöscht.</p>'); }
    $quote = '<p><a href="' . $h($c['page']) . '">' . $h($c['title'] !== '' ? $c['title'] : $c['page']) . '</a> · '
        . $h($c['name'] !== '' ? $c['name'] : 'ohne Namen') . ' · ' . $h(substr($c['date'], 0, 10)) . ' · Status: '
        . ($c['status'] === 'approved' ? 'freigegeben' : 'wartet auf Freigabe') . '</p><blockquote>' . $h($c['message']) . '</blockquote>';
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
        if ($do === 'approve') {
            $c['status'] = 'approved';
            $c['approved'] = date('c', $now);
            file_put_contents($file, json_encode($c, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), LOCK_EX);
            moderation_page(200, 'Freigegeben ✓', $quote . '<p>Der Kommentar steht ab sofort im Fenster „Frage oder Kommentar?“ der Seite; '
                . 'Zahl und Liste erscheinen beim nächsten Aufruf der Seite.</p><p><a href="'
                . $h(moderation_url($config, $mp, $mid, 'delete')) . '">Doch wieder löschen …</a></p>');
        }
        unlink($file);
        @rmdir(dirname($file));
        moderation_page(200, 'Gelöscht ✓', '<p>Der Kommentar ist gelöscht.</p>');
    }
    $label = $do === 'approve' ? 'Freigeben' : 'Löschen';
    moderation_page(200, "Kommentar $label?", $quote . '<form method="post"><button>' . $label . '</button></form>'
        . ($do === 'approve' ? '<p>Freigegebene Kommentare erscheinen öffentlich mit Name, Datum und Text unter der Seite.</p>' : ''));
}

// --- CORS: only allowed origins may use this endpoint ---
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (!in_array($origin, $config['allowed_origins'], true)) { fail('origin', 403); }
header('Access-Control-Allow-Origin: ' . $origin);
header('Vary: Origin');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') {
    header('Access-Control-Allow-Methods: GET, POST');
    header('Access-Control-Max-Age: 86400');
    http_response_code(204);
    exit;
}

// --- housekeeping: forget used challenges and rate-limit entries once they no longer matter ---
// (not for the comment list – it is asked for on every page view and should stay cheap)
if ($action !== 'comments') {
    foreach (glob($config['data_dir'] . '/used/*') ?: [] as $f) {
        if (@filemtime($f) < $now - $config['max_age']) { @unlink($f); }
    }
    foreach (glob($config['data_dir'] . '/rate/*') ?: [] as $f) {
        if (@filemtime($f) < $now - 3600) { @unlink($f); }
    }
    // unapproved comments are not kept forever
    foreach (glob($config['data_dir'] . '/comments/*/*.json') ?: [] as $f) {
        if (@filemtime($f) < $now - 86400 * (int) $config['pending_days']) {
            $c = json_decode((string) @file_get_contents($f), true);
            if (is_array($c) && ($c['status'] ?? '') !== 'approved') { @unlink($f); @rmdir(dirname($f)); }
        }
    }
}

// --- GET: hand out a signed challenge ---
if ($method === 'GET') {
    if ($action === 'comments') {
        $u = (string) ($_GET['uuid'] ?? '');
        if (!preg_match(UUID_RE, $u)) { fail('invalid'); }
        respond(200, ['ok' => true, 'comments' => approved_comments($config, $u)[$u] ?? [], 'version' => endpoint_version()]);
    }
    if ($action !== 'challenge') { fail('invalid'); }
    $payload = b64url(json_encode(['t' => $now, 'r' => bin2hex(random_bytes(12)), 'd' => (int) $config['difficulty']]));
    $sig = b64url(hash_hmac('sha256', $payload, $config['secret'], true));
    respond(200, ['challenge' => $payload . '.' . $sig, 'difficulty' => (int) $config['difficulty']]);
}
if ($method !== 'POST') { fail('invalid', 405); }

// --- POST: check everything, then send ---
if (field('website', 200) !== '') { respond(200, ['ok' => true]); } // honeypot: pretend success, send nothing

$challenge = field('challenge', 500);
$nonce = field('nonce', 40);
$parts = explode('.', $challenge);
if (count($parts) !== 2 || !preg_match('/^\d{1,12}$/', $nonce)) { fail('invalid'); }
list($payload, $sig) = $parts;
if (!hash_equals(b64url(hash_hmac('sha256', $payload, $config['secret'], true)), $sig)) { fail('invalid'); }
$data = json_decode((string) b64url_decode($payload), true);
if (!is_array($data) || !isset($data['t'], $data['d'])) { fail('invalid'); }
$age = $now - (int) $data['t'];
if ($age < $config['min_seconds']) { fail('too_fast'); }
if ($age > $config['max_age']) { fail('expired'); }
if (leading_zero_bits(hash('sha256', $challenge . ':' . $nonce, true)) < (int) $data['d']) { fail('invalid'); }
$used = $config['data_dir'] . '/used/' . hash('sha256', $challenge);
if (file_exists($used)) { fail('expired'); }

$message = field('message', 5000);
$name = field('name', 200);
$email = field('email', 200);
$page = field('page', 500);
$title = field('title', 300);
$type = field('type', 50);
$uuid = field('uuid', 60);
$microdata = field('microdata', 20000);
$publish = field('publish', 5) === '1';
if ($publish && !preg_match(UUID_RE, $uuid)) { fail('invalid'); }
if (text_length($message) < 3) { fail('invalid'); }
if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL) === false) { fail('email'); }
$page_ok = false;
foreach ($config['allowed_origins'] as $o) {
    if (strpos($page, $o . '/') === 0) { $page_ok = true; }
}
if (!$page_ok) { fail('invalid'); }
if (preg_match_all('~https?://|www\.~i', $message) > $config['max_links']) { fail('spam'); }

// rate limit per IP (salted hash, never the address itself)
$ip = $_SERVER['REMOTE_ADDR'] ?? '';
$rate_file = $config['data_dir'] . '/rate/' . hash_hmac('sha256', $ip, $config['secret']);
$times = is_file($rate_file) ? (json_decode((string) file_get_contents($rate_file), true) ?: []) : [];
$times = array_values(array_filter($times, function ($t) use ($now) { return is_int($t) && $t > $now - 3600; }));
if (count($times) >= $config['rate_limit']) { fail('rate_limited', 429); }

// --- with consent: store for publishing (pending until approved via the link in the mail) ---
$comment_id = '';
if ($publish) {
    $comment_id = uuid4();
    $cdir = $config['data_dir'] . '/comments/' . $uuid;
    if (!is_dir($cdir) && !mkdir($cdir, 0700, true)) { fail('server', 500); }
    $stored = ['id' => $comment_id, 'page_uuid' => $uuid, 'page' => $page, 'title' => $title, 'name' => $name,
        'message' => $message, 'date' => date('c', $now), 'status' => 'pending'];
    if (file_put_contents("$cdir/$comment_id.json", json_encode($stored, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), LOCK_EX) === false) {
        fail('server', 500);
    }
    // nobody gets the approval links if the mail fails: then do not keep the comment either
    register_shutdown_function(function () use ($cdir, $comment_id) {
        if (empty($GLOBALS['comment_sent'])) { @unlink("$cdir/$comment_id.json"); @rmdir($cdir); }
    });
}

// --- mail ---
$subject = header_value($config['subject_prefix'] . ($title !== '' ? $title : $page));
$body = "Seite: $page\nTitel: $title\nArt: $type\nKennung (uuid): $uuid\n\n"
    . 'Name: ' . ($name !== '' ? $name : '–') . "\n"
    . 'E-Mail: ' . ($email !== '' ? $email : '–') . "\n\n"
    . $message . "\n";
if ($microdata !== '') { $body .= "\n-- Microdata --\n" . $microdata . "\n"; }
if ($publish) {
    $body = "Darf veröffentlicht werden: ja – wartet auf Freigabe\n"
        . 'Freigeben: ' . moderation_url($config, $uuid, $comment_id, 'approve') . "\n"
        . 'Löschen:   ' . moderation_url($config, $uuid, $comment_id, 'delete') . "\n\n" . $body;
} else {
    $body = "Darf veröffentlicht werden: nein\n\n" . $body;
}
$to_list = recipients($config['to']);
if (!$to_list) { log_error($config, 'no valid recipient in config "to"'); fail('server', 500); }
$to_header = implode(', ', array_map('header_value', $to_list));
$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'From: ' . header_value($config['from']),
];
if ($email !== '') { $headers[] = 'Reply-To: ' . header_value($email); }
$encoded_subject = '=?UTF-8?B?' . base64_encode($subject) . '?=';

if ($config['transport'] === 'smtp') {
    $data = 'Date: ' . date('r') . "\r\n"
        . 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . (substr(strrchr($config['from'], '@'), 1) ?: 'localhost') . ">\r\n"
        . 'To: ' . $to_header . "\r\n"
        . "Subject: $encoded_subject\r\n" . implode("\r\n", $headers) . "\r\n\r\n" . $body;
    $err = smtp_send((array) $config['smtp'], $config['from'], $to_list, $data, $rejected);
    if ($err !== '') { log_error($config, 'smtp: ' . $err); fail('mail', 500); }
    if ($rejected) { log_error($config, "smtp: $rejected of " . count($to_list) . ' recipients rejected (RCPT TO)'); }
    $sent = true;
} elseif ($config['transport'] === 'log') {
    $sent = file_put_contents($config['data_dir'] . '/mail.log',
        '=== ' . date('c') . "\nTo: " . $to_header . "\nSubject: $subject\n" . implode("\n", $headers) . "\n\n" . $body . "\n",
        FILE_APPEND | LOCK_EX) !== false;
} else {
    // with envelope sender first (if configured and a valid address), then once without
    $from_ok = filter_var($config['from'], FILTER_VALIDATE_EMAIL) !== false;
    $sent = false;
    if ($config['envelope_from'] && $from_ok) {
        error_clear_last();
        $sent = @mail($to_header, $encoded_subject, $body, implode("\r\n", $headers), '-f' . $config['from']);
        if (!$sent) { log_error($config, 'mail() with -f failed'); }
    }
    if (!$sent) {
        error_clear_last();
        $sent = @mail($to_header, $encoded_subject, $body, implode("\r\n", $headers));
        if (!$sent) { log_error($config, 'mail() failed'); }
    }
    if (!$sent) { fail('mail', 500); }
}
if (!$sent) { fail('server', 500); }

$GLOBALS['comment_sent'] = true;
touch($used);
$times[] = $now;
file_put_contents($rate_file, json_encode($times), LOCK_EX);
respond(200, ['ok' => true]);
