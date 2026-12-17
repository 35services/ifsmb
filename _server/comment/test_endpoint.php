<?php
/*
 * Tests for comment.php: copies it with a test config into a temp folder, starts PHP's built-in server there
 * (same PHP binary as this script) and checks the protocol and every spam rule. Mails go to a log file.
 *
 *   php _server/comment/test_endpoint.php
 *   docker run --rm -v "$PWD":/app -w /app php:8.3-cli php _server/comment/test_endpoint.php   # another PHP version
 *
 * Exit code 1 if a case fails. Needs PHP 8 (also runs on 7.3). Explained in COMMENTS.md.
 */
declare(strict_types=1);

$origin = 'https://example.org';
$dir = sys_get_temp_dir() . '/comment-endpoint-test-' . bin2hex(random_bytes(4));
$secret = bin2hex(random_bytes(32));
mkdir($dir, 0700, true);
copy(__DIR__ . '/comment.php', $dir . '/index.php');
copy(__DIR__ . '/mailtest.php', $dir . '/mailtest.php');
file_put_contents($dir . '/config.php', '<?php return ' . var_export([
    'to' => 'empfang@example.org',
    'from' => 'website@example.org',
    'allowed_origins' => [$origin],
    'secret' => $secret,
    'difficulty' => 12,      // faster than in production (16), same code path
    'min_seconds' => 2,      // 2, not 1: the server counts whole seconds, so with 1 a challenge issued at x.99 s is
                             // already "1 second old" at x+1.01 s and the "too_fast" case fails at random
    'rate_limit' => 5,
    'max_links' => 3,
    'transport' => 'log',
], true) . ';');

// free port, then the server
$sock = stream_socket_server('tcp://127.0.0.1:0');
$port = (int) substr(strrchr(stream_socket_get_name($sock, false), ':'), 1);
fclose($sock);
$base = "http://127.0.0.1:$port/";
$server = null;
// (re)starts PHP's built-in server; $ini = extra -d settings (sendmail_path can only be set at startup, like on the webspace)
function start_server(array $ini = [])
{
    global $server, $dir, $port, $base;
    if (is_resource($server)) { proc_terminate($server); proc_close($server); usleep(200000); }
    $d = '';
    foreach ($ini as $k => $v) { $d .= ' -d ' . escapeshellarg("$k=$v"); }
    // a string command (PHP 7.3 has no array form); `exec` so that proc_terminate stops the server, not a shell
    $server = proc_open('exec ' . escapeshellarg(PHP_BINARY) . $d . " -S 127.0.0.1:$port -t " . escapeshellarg($dir),
        [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    for ($i = 0; $i < 50 && @file_get_contents($base . 'config.php') === false; $i++) { usleep(100000); }
}
start_server();

function cleanup()
{
    global $server, $dir;
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($it as $f) { $f->isDir() ? rmdir($f->getPathname()) : unlink($f->getPathname()); }
    rmdir($dir);
}
register_shutdown_function('cleanup');

function request(string $method, array $query = [], $post = null, $origin = null): array
{
    global $base;
    $headers = ($origin !== null ? "Origin: $origin\r\n" : '') . "Content-Type: application/x-www-form-urlencoded\r\n";
    $ctx = stream_context_create(['http' => ['method' => $method, 'ignore_errors' => true, 'header' => $headers,
        'content' => $post !== null ? http_build_query($post) : '']]);
    $body = (string) @file_get_contents($base . ($query ? '?' . http_build_query($query) : ''), false, $ctx);
    $lines = function_exists('http_get_last_response_headers') ? (http_get_last_response_headers() ?: []) : ($http_response_header ?? []);
    $status = 0; $acao = '';
    foreach ($lines as $h) {
        if (preg_match('#^HTTP/\S+ (\d+)#', $h, $m)) { $status = (int) $m[1]; }
        if (stripos($h, 'Access-Control-Allow-Origin:') === 0) { $acao = trim(substr($h, 28)); }
    }
    return [$status, json_decode($body, true) ?: [], $acao];
}

function zero_bits(string $b): int
{
    $n = 0;
    foreach (str_split($b) as $c) {
        $o = ord($c);
        if ($o === 0) { $n += 8; continue; }
        for ($m = 0x80; ($o & $m) === 0; $m >>= 1) { $n++; }
        break;
    }
    return $n;
}

// a fresh challenge with its solution, like assets/js/comment.js does it. $aged: the challenge's time is moved back
// by 3 seconds (> min_seconds) and signed again with the test secret, so it is accepted at once – instead of
// sleeping before every POST (that made this test take ~20 s). The "too_fast" case uses a real one (false).
function solved(bool $aged = true): array
{
    global $origin, $secret;
    list(, $j) = request('GET', ['action' => 'challenge'], null, $origin);
    $challenge = $j['challenge'];
    if ($aged) {
        $data = json_decode((string) base64_decode(strtr(explode('.', $challenge)[0], '-_', '+/')), true);
        $data['t'] -= 3;
        $b64url = function (string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); };
        $payload = $b64url(json_encode($data));
        $challenge = $payload . '.' . $b64url(hash_hmac('sha256', $payload, $secret, true));
    }
    for ($n = 0; zero_bits(hash('sha256', $challenge . ':' . $n, true)) < $j['difficulty']; $n++) {}
    return ['challenge' => $challenge, 'nonce' => (string) $n];
}

function comment(array $solved, array $over = []): array
{
    global $origin;
    return request('POST', [], array_merge(['page' => $origin . '/projects/test/', 'title' => 'Testseite', 'type' => 'Project',
        'uuid' => '00000000-0000-4000-8000-000000000000', 'name' => 'Testperson', 'email' => '', 'message' => 'Hallo, ein Test.',
        'website' => '', 'microdata' => '{"type":"https://schema.org/Project"}'], $solved, $over), $origin);
}

$failed = 0;
function check(string $what, bool $ok, $detail = null)
{
    global $failed;
    echo ($ok ? '✓ ' : '✗ ') . $what . ($ok ? '' : '  → ' . json_encode($detail, JSON_UNESCAPED_UNICODE)) . "\n";
    if (!$ok) { $failed++; }
}
$wait = function () { usleep(2200000); }; // > min_seconds (whole seconds: 2.2 s real time is always age ≥ 2); only for the real (not aged) challenge of the first cases
$mails = function () use ($dir) { return substr_count((string) @file_get_contents($dir . '/data/mail.log'), "\n=== ") + (strpos((string) @file_get_contents($dir . '/data/mail.log'), '=== ') === 0 ? 1 : 0); };

list($s, $j) = request('GET', ['action' => 'challenge']);
check('ohne Origin: 403 „origin“', $s === 403 && ($j['error'] ?? '') === 'origin', [$s, $j]);
list($s, $j) = request('GET', ['action' => 'challenge'], null, 'https://fremd.example');
check('fremde Origin: 403', $s === 403, [$s, $j]);
list($s, $j, $acao) = request('GET', ['action' => 'challenge'], null, $origin);
check('Aufgabe für erlaubte Origin, mit CORS-Kopf', $s === 200 && isset($j['challenge']) && $acao === $origin, [$s, $j, $acao]);

$a = solved(false);
list(, $j) = comment($a);
check('sofort gesendet: „too_fast“, Aufgabe bleibt gültig', ($j['error'] ?? '') === 'too_fast', $j);
list(, $j) = comment(['challenge' => substr($a['challenge'], 0, -2) . 'xx', 'nonce' => $a['nonce']]);
check('veränderte Signatur: „invalid“', ($j['error'] ?? '') === 'invalid', $j);
$wait();
list(, $j) = comment(['challenge' => $a['challenge'], 'nonce' => '1']);
check('falsche Lösung: „invalid“', ($j['error'] ?? '') === 'invalid', $j);
list($s, $j) = comment($a, ['email' => 'antwort@example.org', 'message' => "Hallo äöü\r\nBcc: x@example.org"]);
check('gültig: ok', $s === 200 && ($j['ok'] ?? false) === true, [$s, $j]);
$log = (string) file_get_contents($dir . '/data/mail.log');
check('Mail: Betreff, Reply-To, Seite, uuid, Microdata', strpos($log, 'Subject: Kommentar: Testseite') !== false && strpos($log, 'Reply-To: antwort@example.org') !== false
    && strpos($log, 'Seite: https://example.org/projects/test/') !== false && strpos($log, '00000000-0000-4000-8000-000000000000') !== false
    && strpos($log, '-- Microdata --') !== false, $log);
check('Mail: „Bcc:“ aus der Nachricht bleibt im Text, kein Kopf', !preg_match('/^Bcc:/m', strstr($log, "\n\n", true) ?: ''), $log);
list(, $j) = comment($a);
check('dieselbe Aufgabe noch einmal: „expired“', ($j['error'] ?? '') === 'expired', $j);

$b = solved();
list(, $j) = comment($b, ['message' => 'a https://1.example https://2.example https://3.example www.4.example']);
check('4 Links: „spam“', ($j['error'] ?? '') === 'spam', $j);
list(, $j) = comment($b, ['email' => "x@example.org\r\nBcc: a@example.org"]);
check('Zeilenumbruch in der E-Mail-Adresse: „email“', ($j['error'] ?? '') === 'email', $j);
list(, $j) = comment($b, ['page' => 'https://fremd.example/x']);
check('Seite einer fremden Website: „invalid“', ($j['error'] ?? '') === 'invalid', $j);
list(, $j) = comment($b, ['message' => 'x']);
check('zu kurze Nachricht: „invalid“', ($j['error'] ?? '') === 'invalid', $j);
$before = $mails();
list(, $j) = comment([], ['website' => 'https://spam.example']);
check('Honigtopf ausgefüllt: scheinbar ok, aber keine Mail', ($j['ok'] ?? false) === true && $mails() === $before, [$j, $mails()]);

// rate limit: 1 sent so far, 4 more allowed, the 6th within the hour → 429
$pending = [$b, solved(), solved(), solved()];
foreach ($pending as $p) { list(, $j) = comment($p); }
check('5. Nachricht in der Stunde: ok', ($j['ok'] ?? false) === true, $j);
$c = solved();
list($s, $j) = comment($c);
check('6. Nachricht in der Stunde: 429 „rate_limited“', $s === 429 && ($j['error'] ?? '') === 'rate_limited', [$s, $j]);
check('genau 5 Mails verschickt', $mails() === 5, $mails());
check('data/.htaccess sperrt den Ordner (Apache)', trim((string) @file_get_contents($dir . '/data/.htaccess')) === 'Require all denied');

// ---- real mail() via sendmail (on the webspace: transport "mail") ----
// fake sendmail programs: record arguments and mail, or fail
$bin = $dir . '/bin';
mkdir($bin);
$record = $bin . '/sendmail-ok';
file_put_contents($record, "#!/bin/sh\necho \"ARGS: \$*\" >> " . escapeshellarg($dir . '/sendmail.out') . "\ncat >> " . escapeshellarg($dir . '/sendmail.out') . "\nexit 0\n");
$no_f = $bin . '/sendmail-no-f'; // like hosters that refuse a foreign envelope sender
file_put_contents($no_f, "#!/bin/sh\ncase \"\$*\" in *-f*) cat > /dev/null; exit 1;; esac\necho \"ARGS: \$*\" >> " . escapeshellarg($dir . '/sendmail.out') . "\ncat >> " . escapeshellarg($dir . '/sendmail.out') . "\nexit 0\n");
$broken = $bin . '/sendmail-broken';
file_put_contents($broken, "#!/bin/sh\ncat > /dev/null\nexit 1\n");
chmod($record, 0755); chmod($no_f, 0755); chmod($broken, 0755);
$config = require $dir . '/config.php';
$config['transport'] = 'mail';
$config['rate_limit'] = 100;
file_put_contents($dir . '/config.php', '<?php return ' . var_export($config, true) . ';');
$out = function () use ($dir) { return (string) @file_get_contents($dir . '/sendmail.out'); };
$errors = function () use ($dir) { return (string) @file_get_contents($dir . '/data/error.log'); };

start_server(['sendmail_path' => $record . ' -t -i']);
$x = solved(); list($s, $j) = comment($x, ['message' => 'Über mail() verschickt.']);
check('mail(): ok, mit Absender-Umschlag (-f)', $s === 200 && ($j['ok'] ?? false) === true && strpos($out(), '-fwebsite@example.org') !== false, [$s, $j, $out()]);
check('mail(): Empfänger, Betreff (UTF-8), Text', strpos($out(), 'To: empfang@example.org') !== false && strpos($out(), 'Subject: =?UTF-8?B?') !== false
    && strpos($out(), 'Über mail() verschickt.') !== false, $out());

@unlink($dir . '/sendmail.out');
start_server(['sendmail_path' => $no_f . ' -t -i']);
$x = solved(); list($s, $j) = comment($x);
check('Hoster verbietet -f: zweiter Versuch ohne, ok', ($j['ok'] ?? false) === true && strpos($out(), 'ARGS: -t -i') !== false && strpos($out(), '-f') === false, [$j, $out()]);
check('… und Fehlerprotokoll nennt den ersten Versuch', strpos($errors(), 'mail() with -f failed') !== false, $errors());

@unlink($dir . '/data/error.log');
start_server(['sendmail_path' => $broken . ' -t -i']);
$x = solved(); list($s, $j) = comment($x, ['email' => 'antwort@example.org', 'message' => 'Geheimer Text der Nachricht']);
check('sendmail kaputt: 500 „mail“', $s === 500 && ($j['error'] ?? '') === 'mail', [$s, $j]);
check('… Fehlerprotokoll mit PHP-Version und sendmail_path', strpos($errors(), 'mail() failed') !== false && strpos($errors(), 'sendmail_path=' . $broken) !== false && strpos($errors(), '-f…') === false, $errors());
check('… ohne Nachricht und Adressen im Protokoll', strpos($errors(), 'Geheimer Text') === false && strpos($errors(), '@example.org') === false, $errors());
list(, $j) = comment($x);
check('… Aufgabe bleibt nutzbar (nicht verbraucht)', ($j['error'] ?? '') === 'mail', $j);


// ---- transport "smtp": own login at a mail server (fake SMTP server in a second process) ----
$smtp_log = $dir . '/smtp.out';
$smtp_srv = $dir . '/bin/smtp-server.php';
file_put_contents($smtp_srv, <<<'PHP'
<?php
// minimal SMTP server for the test: one connection after another; checks AUTH PLAIN against user "konto" / pass "geheim"
list(, $port, $log) = $argv;
$srv = stream_socket_server("tcp://127.0.0.1:$port", $errno, $errstr);
while ($c = @stream_socket_accept($srv, 60)) {
    $w = function ($l) use ($c) { fwrite($c, $l . "\r\n"); };
    $w('220 fake ESMTP');
    $data = false;
    while (($l = fgets($c)) !== false) {
        file_put_contents($log, $l, FILE_APPEND);
        if ($data) { if ($l === ".\r\n") { $data = false; $w('250 queued'); } continue; }
        $u = strtoupper(substr($l, 0, 4));
        if ($u === 'EHLO') { $w('250-fake'); $w('250 AUTH PLAIN'); }
        elseif ($u === 'AUTH') { $w(trim(substr($l, 11)) === base64_encode("\0konto\0geheim") ? '235 ok' : '535 5.7.8 bad credentials for konto@example.org'); }
        elseif ($u === 'RCPT' && strpos($l, 'abgelehnt@') !== false) { $w('550 5.1.1 no such user abgelehnt@example.org'); }
        elseif ($u === 'MAIL' || $u === 'RCPT') { $w('250 ok'); }
        elseif ($u === 'DATA') { $data = true; $w('354 go'); }
        elseif ($u === 'QUIT') { $w('221 bye'); break; }
        else { $w('500 ?'); }
    }
    fclose($c);
}
PHP
);
$sock = stream_socket_server('tcp://127.0.0.1:0');
$smtp_port = (int) substr(strrchr(stream_socket_get_name($sock, false), ':'), 1);
fclose($sock);
$smtp_proc = proc_open('exec ' . escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($smtp_srv) . " $smtp_port " . escapeshellarg($smtp_log),
    [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
register_shutdown_function(function () use ($smtp_proc) { if (is_resource($smtp_proc)) { proc_terminate($smtp_proc); proc_close($smtp_proc); } });
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $smtp_port); $i++) { usleep(100000); }
// writes the SMTP settings and restarts the server (OPcache would keep the old config.php for a while);
// sendmail stays broken – SMTP must not need it
$smtp_config = function (array $smtp, $to = 'empfang@example.org') use ($dir, $broken) {
    $c = require $dir . '/config.php';
    $c['transport'] = 'smtp';
    $c['to'] = $to;
    $c['smtp'] = $smtp;
    file_put_contents($dir . '/config.php', '<?php return ' . var_export($c, true) . ';');
    start_server(['sendmail_path' => $broken . ' -t -i']);
};
@unlink($dir . '/data/error.log');
$smtp_config(['host' => '127.0.0.1', 'port' => $smtp_port, 'secure' => '', 'user' => 'konto', 'pass' => 'geheim', 'timeout' => 5]);
$x = solved(); list($s, $j) = comment($x, ['email' => 'antwort@example.org', 'message' => "Per SMTP – äöü\n.Zeile mit Punkt am Anfang"]);
$talk = (string) @file_get_contents($smtp_log);
check('smtp: ok, obwohl sendmail kaputt ist', $s === 200 && ($j['ok'] ?? false) === true, [$s, $j, $talk]);
check('smtp: Anmeldung, Umschlag-Absender und Empfänger', strpos($talk, 'AUTH PLAIN ' . base64_encode("\0konto\0geheim")) !== false
    && strpos($talk, 'MAIL FROM:<website@example.org>') !== false && strpos($talk, 'RCPT TO:<empfang@example.org>') !== false, $talk);
check('smtp: Kopf (Date, Message-ID, To, Subject, Reply-To) und Text mit Umlauten', preg_match('/^Date: /m', $talk) && preg_match('/^Message-ID: <[0-9a-f]+@example\.org>/m', $talk)
    && strpos($talk, "To: empfang@example.org\r\n") !== false && strpos($talk, 'Subject: =?UTF-8?B?') !== false
    && strpos($talk, 'Reply-To: antwort@example.org') !== false && strpos($talk, "Per SMTP – äöü\r\n") !== false, $talk);
check('smtp: Punkt am Zeilenanfang verdoppelt, Zeilenenden CRLF', strpos($talk, "\r\n..Zeile mit Punkt") !== false && !preg_match("/[^\r]\n/", $talk), $talk);

$smtp_config(['host' => '127.0.0.1', 'port' => $smtp_port, 'secure' => '', 'user' => 'konto', 'pass' => 'falsch', 'timeout' => 5]);
$x = solved(); list($s, $j) = comment($x, ['message' => 'Geheimer Text der Nachricht']);
check('smtp: falsches Passwort → 500 „mail“', $s === 500 && ($j['error'] ?? '') === 'mail', [$s, $j]);
check('… Protokoll mit Grund (535), ohne Passwort, Adressen und Nachricht', strpos($errors(), 'smtp: AUTH: 535') !== false && strpos($errors(), 'falsch') === false
    && strpos($errors(), '@') === false && strpos($errors(), 'Geheimer') === false, $errors());

@unlink($dir . '/data/error.log');
$smtp_config(['host' => '127.0.0.1', 'port' => 9, 'secure' => '', 'timeout' => 3]);
$x = solved(); list($s, $j) = comment($x);
check('smtp: Server nicht erreichbar → „mail“, Protokoll „connect“', ($j['error'] ?? '') === 'mail' && strpos($errors(), 'smtp: connect') !== false, [$j, $errors()]);

// several recipients ('to' as list or comma-separated): one RCPT TO each, all in "To:"; one rejected → still sent
$ok_smtp = ['host' => '127.0.0.1', 'port' => $smtp_port, 'secure' => '', 'user' => 'konto', 'pass' => 'geheim', 'timeout' => 5];
@unlink($smtp_log); @unlink($dir . '/data/error.log');
$smtp_config($ok_smtp, ['empfang@example.org', 'zweite@example.org', 'EMPFANG@example.org', 'keine-adresse']);
$x = solved(); list($s, $j) = comment($x);
$talk = (string) @file_get_contents($smtp_log);
check('smtp: Liste → ein RCPT TO je gültiger Adresse, doppelte und ungültige weg', $s === 200 && substr_count($talk, 'RCPT TO:') === 2
    && strpos($talk, 'RCPT TO:<zweite@example.org>') !== false && strpos($talk, "To: empfang@example.org, zweite@example.org\r\n") !== false, [$s, $j, $talk]);
@unlink($smtp_log);
$smtp_config($ok_smtp, 'empfang@example.org, abgelehnt@example.org');
$x = solved(); list($s, $j) = comment($x);
$talk = (string) @file_get_contents($smtp_log);
check('smtp: kommagetrennt, eine Adresse abgelehnt → trotzdem verschickt', $s === 200 && substr_count($talk, 'RCPT TO:') === 2
    && strpos($talk, "\r\n.\r\n") !== false, [$s, $j, $talk]);
check('… Protokoll „1 of 2 recipients rejected“, ohne Adressen', strpos($errors(), '1 of 2 recipients rejected') !== false && strpos($errors(), '@') === false, $errors());
$smtp_config($ok_smtp, 'abgelehnt@example.org');
$x = solved(); list($s, $j) = comment($x);
check('smtp: einzige Adresse abgelehnt → 500 „mail“', $s === 500 && ($j['error'] ?? '') === 'mail' && strpos($errors(), 'RCPT TO: 550') !== false, [$s, $j, $errors()]);
$smtp_config($ok_smtp, 'keine-adresse');
$x = solved(); list($s, $j) = comment($x);
check('keine gültige Empfängeradresse → 500 „server“, Protokoll', $s === 500 && ($j['error'] ?? '') === 'server' && strpos($errors(), 'no valid recipient') !== false, [$s, $j, $errors()]);
$smtp_config($ok_smtp, 'empfang@example.org');


// ---- mailtest.php (check on the webspace) ----
$mt = function (string $query = '') use ($base) { return (string) @file_get_contents($base . 'mailtest.php' . $query); };
$c = require $dir . '/config.php';
$c['smtp'] = ['host' => '127.0.0.1', 'port' => $smtp_port, 'secure' => '', 'user' => 'konto', 'pass' => 'geheim', 'timeout' => 5];
$c['mailtest_key'] = 'schluessel123';
file_put_contents($dir . '/config.php', '<?php return ' . var_export($c, true) . ';');
start_server(['sendmail_path' => $broken . ' -t -f hoster@example.net']);
@unlink($smtp_log);
$o = $mt();
check('mailtest: ohne Schlüssel nur Anzeige, nichts verschickt', strpos($o, 'Ohne Schlüssel') !== false && strpos($o, 'transport: smtp') !== false
    && strpos((string) @file_get_contents($smtp_log), 'AUTH') === false, $o);
check('mailtest: Funktionen aus index.php, keine Anfrage bearbeitet (kein JSON)', strpos($o, 'SMTP-Verbindung 127.0.0.1') !== false && strpos($o, '{"ok"') === false, $o);
check('mailtest: Adressen maskiert (sendmail_path, from, Protokoll)', strpos($o, '…@example.net') !== false && strpos($o, 'hoster@') === false
    && strpos($o, 'website@') === false, $o);
check('mailtest: falscher Schlüssel → nichts verschickt', strpos($mt('?key=falsch'), 'Ohne Schlüssel') !== false && strpos((string) @file_get_contents($smtp_log), 'AUTH') === false);
$o = $mt('?key=schluessel123');
check('mailtest: mit Schlüssel → Testmail per SMTP', strpos($o, 'SMTP mit Anmeldung: verschickt ✓') !== false
    && strpos((string) @file_get_contents($smtp_log), 'Subject: Mailtest ') !== false, [$o, @file_get_contents($smtp_log)]);


// ---- public comments: consent, storage, approval links, list, version ----
$c = require $dir . '/config.php';
$c['transport'] = 'log';
$c['rate_limit'] = 100;
file_put_contents($dir . '/config.php', '<?php return ' . var_export($c, true) . ';');
start_server();
$page_uuid = '00000000-0000-4000-8000-000000000000';
$stored = function () use ($dir, $page_uuid) { return glob($dir . "/data/comments/$page_uuid/*.json") ?: []; };
$x = solved(); list(, $j) = comment($x);
check('ohne Zustimmung: verschickt, aber nichts gespeichert', ($j['ok'] ?? false) === true && $stored() === [], [$j, $stored()]);
@unlink($dir . '/data/mail.log');
$x = solved(); list(, $j) = comment($x, ['publish' => '1', 'name' => 'Kim', 'email' => 'kim@example.org', 'message' => "Toller Beitrag!\nZweite Zeile <b>"]);
$files = $stored();
$sc = $files ? json_decode((string) file_get_contents($files[0]), true) : [];
check('mit Zustimmung: gespeichert als „pending“, ohne E-Mail-Adresse', ($j['ok'] ?? false) === true && count($files) === 1
    && ($sc['status'] ?? '') === 'pending' && strpos((string) file_get_contents($files[0] ?? '/dev/null'), 'kim@') === false, [$j, $sc]);
$log = (string) @file_get_contents($dir . '/data/mail.log');
preg_match('~Freigeben: (\S+)~', $log, $ma); preg_match('~Löschen:\s+(\S+)~', $log, $md);
check('Mail: „Darf veröffentlicht werden: ja“ mit Freigeben- und Löschen-Link', strpos($log, 'Darf veröffentlicht werden: ja') !== false
    && isset($ma[1], $md[1]) && strpos($ma[1], $base . '?action=moderate') === 0, $log);
$list = function ($origin_ = null) use ($page_uuid, $origin) { return request('GET', ['action' => 'comments', 'uuid' => $page_uuid], null, $origin_ ?? $origin); };
list($s, $j) = $list();
check('Liste: wartende Kommentare erscheinen nicht', $s === 200 && ($j['comments'] ?? null) === [], [$s, $j]);
$get = function (string $url, string $method = 'GET') {
    $ctx = stream_context_create(['http' => ['method' => $method, 'ignore_errors' => true, 'header' => "Content-Type: application/x-www-form-urlencoded\r\n", 'content' => '']]);
    $body = (string) @file_get_contents($url, false, $ctx);
    $lines = function_exists('http_get_last_response_headers') ? (http_get_last_response_headers() ?: []) : ($http_response_header ?? []);
    preg_match('#^HTTP/\S+ (\d+)#', $lines[0] ?? '', $m);
    return [(int) ($m[1] ?? 0), $body];
};
list($s, $html) = $get($ma[1] ?? $base);
check('Freigabe-Link (GET): zeigt Kommentar und Knopf, ändert nichts', $s === 200 && strpos($html, '<button>Freigeben</button>') !== false
    && strpos($html, 'Toller Beitrag!') !== false && strpos($html, '&lt;b&gt;') !== false
    && (json_decode((string) file_get_contents($files[0]), true)['status'] ?? '') === 'pending', [$s, $html]);
list($s) = $get(str_replace('do=approve', 'do=delete', $ma[1] ?? ''));
check('Link mit falscher Signatur (anderes do): 403', $s === 403, $s);
list($s, $html) = $get($ma[1] ?? $base, 'POST');
check('Freigeben (POST): freigegeben', $s === 200 && strpos($html, 'Freigegeben ✓') !== false
    && (json_decode((string) file_get_contents($files[0]), true)['status'] ?? '') === 'approved', [$s, $html]);
list($s, $j) = $list();
$one = $j['comments'][0] ?? [];
check('Liste: freigegebener Kommentar mit Name, Text, Datum – ohne E-Mail', count($j['comments'] ?? []) === 1 && ($one['name'] ?? '') === 'Kim'
    && ($one['message'] ?? '') === "Toller Beitrag!\nZweite Zeile <b>" && isset($one['date'], $one['id']) && !isset($one['email']) && !isset($one['page']), $j);
list($s, $j) = $list('https://fremd.example');
check('Liste für fremde Origin: 403', $s === 403, [$s, $j]);
list($s, $j) = request('GET', ['action' => 'comments', 'uuid' => '../used'], null, $origin);
check('Liste mit ungültiger uuid: „invalid“', ($j['error'] ?? '') === 'invalid', $j);
$want = substr(hash('sha256', str_replace("\r\n", "\n", (string) file_get_contents(__DIR__ . '/comment.php'))), 0, 12);
list($s, $j) = request('GET', ['action' => 'version']);
check('Version ohne Origin: Hash der Datei (12 Zeichen)', $s === 200 && ($j['version'] ?? '') === $want, [$s, $j, $want]);
check('… und in der Kommentarliste', ($list()[1]['version'] ?? '') === $want);
$fh = function (string $text) { return substr(hash('sha256', str_replace("\r\n", "\n", $text)), 0, 12); };
list(, $j) = request('GET', ['action' => 'version']);
check('Version: Hash jeder Datei im Ordner (index.php, mailtest.php, data/.htaccess)', ($j['files']['index.php'] ?? '') === $want
    && ($j['files']['mailtest.php'] ?? '') === $fh((string) file_get_contents(__DIR__ . '/mailtest.php'))
    && ($j['files']['data/.htaccess'] ?? '') === $fh("Require all denied\n"), $j);
check('Version: Einstellungen in Ordnung → keine Probleme, nur Namen', ($j['config_problems'] ?? null) === [] && isset($j['php']), $j);
// a broken config.php still answers – with the names of the settings, never their values
$good = file_get_contents($dir . '/config.php');
$bad = require $dir . '/config.php';
$bad['secret'] = 'kurz'; $bad['to'] = 'keine-adresse'; $bad['transport'] = 'smtp'; $bad['smtp'] = [];
file_put_contents($dir . '/config.php', '<?php return ' . var_export($bad, true) . ';');
start_server();
list($s, $j) = request('GET', ['action' => 'version']);
check('Version mit kaputter config.php: antwortet, nennt secret, to, smtp', $s === 200 && ($j['config_problems'] ?? []) === ['to', 'secret', 'smtp']
    && strpos(json_encode($j), 'kurz') === false && strpos(json_encode($j), 'keine-adresse') === false, [$s, $j]);
@unlink($dir . '/mailtest.php');
list(, $j) = request('GET', ['action' => 'version']);
check('Version: fehlende Datei → null', array_key_exists('mailtest.php', $j['files'] ?? []) && $j['files']['mailtest.php'] === null, $j);
copy(__DIR__ . '/mailtest.php', $dir . '/mailtest.php');
file_put_contents($dir . '/config.php', $good);
start_server();
list($s, $j) = request('GET', ['action' => 'export']);
check('Export gibt es nicht mehr', $s !== 200 || !isset($j['pages']), [$s, $j]);
list($s, $html) = $get($md[1] ?? $base, 'POST');
check('Löschen (POST): Datei weg, Liste leer', $s === 200 && $stored() === [] && ($list()[1]['comments'] ?? null) === [], [$s, $html]);
list($s) = $get($md[1] ?? $base);
check('Link zu gelöschtem Kommentar: 404', $s === 404, $s);

// old unapproved comments are removed, approved ones stay
$x = solved(); comment($x, ['publish' => '1', 'message' => 'alt und nicht freigegeben']);
$old = $stored()[0] ?? '';
touch($old, time() - 86400 * 61);
request('GET', ['action' => 'challenge'], null, $origin);
check('nicht freigegebene nach 60 Tagen gelöscht', $old !== '' && !is_file($old), $old);

// mail fails → the comment is not kept (nobody got the links)
$c['transport'] = 'smtp';
$c['smtp'] = ['host' => '127.0.0.1', 'port' => 9, 'secure' => '', 'timeout' => 3];
file_put_contents($dir . '/config.php', '<?php return ' . var_export($c, true) . ';');
start_server();
$x = solved(); list(, $j) = comment($x, ['publish' => '1']);
check('Mail fehlgeschlagen: „mail“ und nichts gespeichert', ($j['error'] ?? '') === 'mail' && $stored() === [], [$j, $stored()]);

echo "\n" . ($failed ? "✗ $failed Fälle fehlgeschlagen" : '✓ Alle Fälle bestanden') . ' (PHP ' . PHP_VERSION . ")\n";
exit($failed ? 1 : 0);
