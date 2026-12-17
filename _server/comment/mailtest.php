<?php
/*
 * Mail check for the comment endpoint on the webspace – upload next to index.php (= comment.php) when mails do not
 * arrive, open it in the browser, DELETE it afterwards. Explained in COMMENTS.md ("Mailversand auf dem Webspace prüfen").
 *
 * Without key: shows the PHP mail settings, the end of data/error.log and tests the SMTP connection (encrypted,
 * without login, nothing delivered). With ?key=<mailtest_key from config.php>: sends one test mail to `to` –
 * via SMTP if config.php has login data, otherwise via mail() with and without envelope sender.
 * Addresses are masked in the output. No mailtest_key in config.php = never sends anything.
 */
declare(strict_types=1);
header('Content-Type: text/plain; charset=utf-8');

define('COMMENT_ENDPOINT_FUNCTIONS_ONLY', true);
$endpoint = is_file(__DIR__ . '/index.php') ? __DIR__ . '/index.php' : __DIR__ . '/comment.php';
require $endpoint;                                   // only the functions (smtp_send), no request handling
$c = @include __DIR__ . '/config.php';
$mask = function (string $s) { return preg_replace('/\S+@(\S+)/', '…@$1', $s); };
$yn = function (bool $b) { return $b ? 'ja' : 'NEIN'; };

echo 'PHP: ', PHP_VERSION, ' (', PHP_SAPI, ")\n";
echo 'config.php gelesen: ', $yn(is_array($c)), ' – transport: ', is_array($c) ? ($c['transport'] ?? 'mail') : '?', "\n";
echo 'mail() vorhanden: ', $yn(function_exists('mail')), ' · gesperrte Funktionen: ', ini_get('disable_functions') ?: '(keine)', "\n";
echo 'sendmail_path: ', $mask((string) ini_get('sendmail_path')) ?: '(leer)', "\n";
$sp = preg_split('/\s+/', trim((string) ini_get('sendmail_path')))[0] ?? '';
echo 'sendmail-Programm ausführbar: ', $sp !== '' ? $yn(@is_executable($sp)) : '?', "\n";
echo 'stream_socket_client vorhanden: ', $yn(function_exists('stream_socket_client')), ' · openssl: ', $yn(extension_loaded('openssl')), "\n";
echo 'Absender (from): ', is_array($c) && isset($c['from']) ? $mask($c['from']) : '?', "\n";
$to = is_array($c) ? recipients($c['to'] ?? '') : [];
echo 'Empfänger (to): ', $to ? count($to) . ' – ' . $mask(implode(', ', $to)) : 'KEINE gültige Adresse', "\n";
$log = is_array($c) ? ($c['data_dir'] ?? __DIR__ . '/data') . '/error.log' : '';
echo 'data/error.log: ', $log !== '' && is_file($log)
    ? "\n  " . $mask(str_replace("\n", "\n  ", trim(implode('', array_slice(file($log), -5)))))
    : '(keins)', "\n";
if (!is_array($c)) { exit; }

// SMTP server: from config.php, otherwise the MX of the sender's domain
$smtp = !empty($c['smtp']['host']) ? $c['smtp'] : [];
if (!$smtp) {
    $domain = substr((string) strrchr((string) ($c['from'] ?? ''), '@'), 1);
    $mx = [];
    if ($domain !== '' && function_exists('getmxrr') && @getmxrr($domain, $mx) && $mx) { $smtp = ['host' => $mx[0], 'port' => 587, 'secure' => 'tls']; }
}
if ($smtp) {
    $probe = $smtp;
    unset($probe['user'], $probe['pass']);
    $probe += ['port' => 587, 'secure' => 'tls'];
    echo "\nSMTP-Verbindung ", $probe['host'], ':', $probe['port'], ' (', $probe['secure'] ?: 'unverschlüsselt', ', ohne Anmeldung): ',
        $mask(smtp_send($probe + ['timeout' => 10], 'test@example.org', 'test@example.org', "Subject: x\r\n\r\nx") ?: 'angenommen'), "\n";
    echo "  (erwartet: eine Ablehnung bei MAIL FROM, RCPT TO oder der Nachricht, z. B. 530/550/554 – dann klappen Verbindung und Verschlüsselung)\n";
}

$key = (string) ($c['mailtest_key'] ?? '');
if ($key === '' || !hash_equals($key, (string) ($_GET['key'] ?? ''))) {
    echo "\n(Ohne Schlüssel wird nichts verschickt – Schlüssel: 'mailtest_key' in config.php.)\n";
    exit;
}
$subject = 'Mailtest ' . date('Y-m-d H:i');
$text = "Test vom Kommentar-Endpunkt – äöü.\n";
$to_header = implode(', ', $to);
if (!empty($c['smtp']['user'])) {
    $data = 'Date: ' . date('r') . "\r\nTo: " . $to_header . "\r\nFrom: " . $c['from']
        . "\r\nSubject: $subject (SMTP)\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" . $text;
    $e = smtp_send($c['smtp'], $c['from'], $to, $data, $rejected);
    echo "\nSMTP mit Anmeldung: ", $e === '' ? 'verschickt ✓' : 'FEHLER – ' . $mask($e),
        $e === '' && $rejected ? " (aber $rejected von " . count($to) . ' Empfänger*innen abgelehnt)' : '', "\n";
} else {
    echo "\nSMTP mit Anmeldung: keine Zugangsdaten in config.php ('smtp' => [...]) – teste mail()\n";
    $h = "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nFrom: " . $c['from'];
    foreach (['mit -f' => '-f' . $c['from'], 'ohne -f' => null] as $what => $param) {
        error_clear_last();
        $ok = $param === null ? @mail($to_header, "$subject ($what)", $text, $h) : @mail($to_header, "$subject ($what)", $text, $h, $param);
        $err = error_get_last();
        echo "mail() $what: ", $ok ? 'true (vom Server angenommen)' : 'FALSE', $err ? ' – ' . $mask($err['message']) : '', "\n";
    }
}
