<?php
// Copy to config.php next to comment.php and fill in. config.php is never committed (.gitignore).
return [
    // Who gets the comments (and the approve/delete links) – stays on the server, never on the website.
    // One address, several separated by commas, or a list: ['a@example.org', 'b@example.org'].
    // Everyone gets the same mail and sees the other recipients in "To:"; any of them can approve or delete.
    'to' => 'comments@example.org',
    // Sender address: must belong to the webspace's own domain, otherwise mails land in spam
    'from' => 'website@example.org',
    'subject_prefix' => 'Kommentar: ',
    // Pages that may send comments (scheme + host, no trailing slash)
    'allowed_origins' => ['https://example.org'],
    // Long random string for signing challenges and hashing IP addresses: php -r 'echo bin2hex(random_bytes(32)), "\n";'
    'secret' => '',
    // Where used challenges and the hourly rate limit are kept – best outside the web root
    'data_dir' => __DIR__ . '/data',
    // Proof of work in zero bits: 16 ≈ under a second in a browser, each +1 doubles it
    'difficulty' => 16,
    'min_seconds' => 3,
    'max_age' => 7200,
    'rate_limit' => 5,
    'max_links' => 3,
    // "mail" = PHP mail(); "smtp" = own SMTP login (see 'smtp' below); "log" = append to data_dir/mail.log (local tests)
    'transport' => 'mail',
    // Pass `from` as envelope sender (sendmail -f) – many hosters only deliver with it; without it on failure
    'envelope_from' => true,
    // transport "smtp": log in to a mail server directly – when PHP's mail() does not work on the webspace
    // (sendmail missing). Ideally the mailbox of `from` at your hoster; secure "tls" (port 587) or "ssl" (465).
    // 'smtp' => ['host' => 'smtp.example.org', 'port' => 587, 'secure' => 'tls', 'user' => 'website@example.org', 'pass' => '…'],
    // Key for mailtest.php (?key=…) – only while checking mail on the webspace; empty = mailtest never sends.
    // Generate: php -r 'echo bin2hex(random_bytes(8));'
    'mailtest_key' => '',
    // Public address of this script, for the approve/delete links in the mail ('' = taken from the request)
    'base_url' => '',
    // Unapproved public comments are deleted after this many days
    'pending_days' => 60,
];
