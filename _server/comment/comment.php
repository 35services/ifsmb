<?php
/*
 * Comment endpoint for „💬 Frage oder Kommentar?“ (_includes/comment-button.html, assets/js/comment.js).
 * Runs on any PHP webspace (PHP 8; the code also still runs on 7.3, mail() or a log file for testing); no database, no third-party service.
 * Setup and testing: README.md next to this file; checking mail on the webspace: mailtest.php. Settings (recipient, allowed origins, secret): config.php
 * (copy of config.example.php, never committed).
 *
 * Protocol (both requests cross-origin from the static site, answered with CORS headers for allowed origins only):
 *   GET  comment.php?action=challenge  → {"challenge": "<payload>.<hmac>", "difficulty": n}
 *   POST comment.php (form-urlencoded) → {"ok": true} or {"ok": false, "error": "<code>"}
 *
 * Spam protection, all on this server:
 *   - proof of work: the browser finds a nonce so that sha256("<challenge>:<nonce>") starts with `difficulty`
 *     zero bits (about a second of work in a browser, expensive for mass sending)
 *   - the challenge is signed (HMAC) and timed: not before `min_seconds`, not after `max_age`, each one only once
 *   - honeypot field "website" must stay empty, Origin must be allowed, at most `max_links` links in the message
 *   - rate limit per IP: at most `rate_limit` messages per hour; stored as a salted hash, deleted after an hour
 */
declare(strict_types=1);

// mailtest.php only needs the functions (smtp_send …): they are declared when the file is compiled, so stop here
if (defined('COMMENT_ENDPOINT_FUNCTIONS_ONLY')) { return; }

$config = require __DIR__ . '/config.php';
$config += [
    'to' => '',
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
    'smtp' => [],            // ['host' => 'smtp.example.org', 'port' => 587, 'secure' => 'tls', 'user' => '…', 'pass' => '…', 'timeout' => 15]
];

// Sends one mail over SMTP (secure: "tls" = STARTTLS, "ssl" = implicit TLS, "" = plain, only for tests)
// → '' on success, otherwise a short reason (server reply without addresses)
function smtp_send(array $smtp, string $from, string $to, string $data): string
{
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
    if ($err === '') { $err = $cmd("RCPT TO:<$to>", [250, 251], 'RCPT TO'); }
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

if ($config['secret'] === '' || strlen($config['secret']) < 32) { fail('server', 500); }
if (!is_dir($config['data_dir']) && !mkdir($config['data_dir'], 0700, true)) { fail('server', 500); }
foreach (['used', 'rate'] as $sub) {
    $dir = $config['data_dir'] . '/' . $sub;
    if (!is_dir($dir) && !mkdir($dir, 0700, true)) { fail('server', 500); }
}
// data_dir may sit inside the web root: keep Apache from serving it (nginx: see README)
if (!is_file($config['data_dir'] . '/.htaccess')) { @file_put_contents($config['data_dir'] . '/.htaccess', "Require all denied\n"); }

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
$now = time();
foreach (glob($config['data_dir'] . '/used/*') ?: [] as $f) {
    if (@filemtime($f) < $now - $config['max_age']) { @unlink($f); }
}
foreach (glob($config['data_dir'] . '/rate/*') ?: [] as $f) {
    if (@filemtime($f) < $now - 3600) { @unlink($f); }
}

// --- GET: hand out a signed challenge ---
if ($method === 'GET') {
    if (($_GET['action'] ?? '') !== 'challenge') { fail('invalid'); }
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

// --- mail ---
$subject = header_value($config['subject_prefix'] . ($title !== '' ? $title : $page));
$body = "Seite: $page\nTitel: $title\nArt: $type\nKennung (uuid): $uuid\n\n"
    . 'Name: ' . ($name !== '' ? $name : '–') . "\n"
    . 'E-Mail: ' . ($email !== '' ? $email : '–') . "\n\n"
    . $message . "\n";
if ($microdata !== '') { $body .= "\n-- Microdata --\n" . $microdata . "\n"; }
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
        . 'To: ' . header_value($config['to']) . "\r\n"
        . "Subject: $encoded_subject\r\n" . implode("\r\n", $headers) . "\r\n\r\n" . $body;
    $err = smtp_send((array) $config['smtp'], $config['from'], $config['to'], $data);
    if ($err !== '') { log_error($config, 'smtp: ' . $err); fail('mail', 500); }
    $sent = true;
} elseif ($config['transport'] === 'log') {
    $sent = file_put_contents($config['data_dir'] . '/mail.log',
        '=== ' . date('c') . "\nTo: " . $config['to'] . "\nSubject: $subject\n" . implode("\n", $headers) . "\n\n" . $body . "\n",
        FILE_APPEND | LOCK_EX) !== false;
} else {
    // with envelope sender first (if configured and a valid address), then once without
    $from_ok = filter_var($config['from'], FILTER_VALIDATE_EMAIL) !== false;
    $sent = false;
    if ($config['envelope_from'] && $from_ok) {
        error_clear_last();
        $sent = @mail($config['to'], $encoded_subject, $body, implode("\r\n", $headers), '-f' . $config['from']);
        if (!$sent) { log_error($config, 'mail() with -f failed'); }
    }
    if (!$sent) {
        error_clear_last();
        $sent = @mail($config['to'], $encoded_subject, $body, implode("\r\n", $headers));
        if (!$sent) { log_error($config, 'mail() failed'); }
    }
    if (!$sent) { fail('mail', 500); }
}
if (!$sent) { fail('server', 500); }

touch($used);
$times[] = $now;
file_put_contents($rate_file, json_encode($times), LOCK_EX);
respond(200, ['ok' => true]);
