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
mkdir($dir, 0700, true);
copy(__DIR__ . '/comment.php', $dir . '/index.php');
file_put_contents($dir . '/config.php', '<?php return ' . var_export([
    'to' => 'empfang@example.org',
    'from' => 'website@example.org',
    'allowed_origins' => [$origin],
    'secret' => bin2hex(random_bytes(32)),
    'difficulty' => 12,      // faster than in production (16), same code path
    'min_seconds' => 1,
    'rate_limit' => 5,
    'max_links' => 3,
    'transport' => 'log',
], true) . ';');

// free port, then the server
$sock = stream_socket_server('tcp://127.0.0.1:0');
$port = (int) substr(strrchr(stream_socket_get_name($sock, false), ':'), 1);
fclose($sock);
// a string command (PHP 7.3 has no array form); `exec` so that proc_terminate stops the server, not a shell
$server = proc_open('exec ' . escapeshellarg(PHP_BINARY) . " -S 127.0.0.1:$port -t " . escapeshellarg($dir),
    [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
$base = "http://127.0.0.1:$port/";
for ($i = 0; $i < 50 && @file_get_contents($base . 'config.php') === false; $i++) { usleep(100000); }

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

// a fresh challenge with its solution, like assets/js/comment.js does it
function solved(): array
{
    global $origin;
    list(, $j) = request('GET', ['action' => 'challenge'], null, $origin);
    for ($n = 0; zero_bits(hash('sha256', $j['challenge'] . ':' . $n, true)) < $j['difficulty']; $n++) {}
    return ['challenge' => $j['challenge'], 'nonce' => (string) $n];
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
$wait = function () { usleep(1200000); }; // > min_seconds
$mails = function () use ($dir) { return substr_count((string) @file_get_contents($dir . '/data/mail.log'), "\n=== ") + (strpos((string) @file_get_contents($dir . '/data/mail.log'), '=== ') === 0 ? 1 : 0); };

list($s, $j) = request('GET', ['action' => 'challenge']);
check('ohne Origin: 403 „origin“', $s === 403 && ($j['error'] ?? '') === 'origin', [$s, $j]);
list($s, $j) = request('GET', ['action' => 'challenge'], null, 'https://fremd.example');
check('fremde Origin: 403', $s === 403, [$s, $j]);
list($s, $j, $acao) = request('GET', ['action' => 'challenge'], null, $origin);
check('Aufgabe für erlaubte Origin, mit CORS-Kopf', $s === 200 && isset($j['challenge']) && $acao === $origin, [$s, $j, $acao]);

$a = solved();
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

$b = solved(); $wait();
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
$wait();
foreach ($pending as $p) { list(, $j) = comment($p); }
check('5. Nachricht in der Stunde: ok', ($j['ok'] ?? false) === true, $j);
$c = solved(); $wait();
list($s, $j) = comment($c);
check('6. Nachricht in der Stunde: 429 „rate_limited“', $s === 429 && ($j['error'] ?? '') === 'rate_limited', [$s, $j]);
check('genau 5 Mails verschickt', $mails() === 5, $mails());
check('data/.htaccess sperrt den Ordner (Apache)', trim((string) @file_get_contents($dir . '/data/.htaccess')) === 'Require all denied');

echo "\n" . ($failed ? "✗ $failed Fälle fehlgeschlagen" : '✓ Alle Fälle bestanden') . ' (PHP ' . PHP_VERSION . ")\n";
exit($failed ? 1 : 0);
