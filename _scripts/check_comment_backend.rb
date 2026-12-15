#!/usr/bin/env ruby
# frozen_string_literal: true

# Is the comment endpoint on the webspace exactly what is in this repository? Compares every file of the upload folder
# (index.php, mailtest.php, data/.htaccess) with the repository – on the webspace (?action=version) and, if given, in a
# local upload folder – and shows which settings in the webspace's config.php are missing or wrong (names only).
#
#   ruby _scripts/check_comment_backend.rb                     # repository ↔ webspace
#   ruby _scripts/check_comment_backend.rb <upload folder>     # also the local folder that gets uploaded
#   ruby _scripts/check_comment_backend.rb --sync <folder>     # first bring the folder up to date (code only:
#                                                              # config.php and the comments in data/ stay untouched)
#   ruby _scripts/check_comment_backend.rb --nur-warnen        # in a workflow: report, but never fail
#
# Hash = first 12 hex digits of SHA-256 with normalised line endings – the same formula as endpoint_version() and
# endpoint_files() in _server/comment/comment.php and _plugins/comment_version.rb. Address: `comments.endpoint` in
# _config.yml. Exit code 1 if anything differs, is missing or the webspace cannot be reached. COMMENTS.md, „Version prüfen“.
require "digest"
require "fileutils"
require "json"
require "net/http"
require "uri"
require "yaml"

ROOT = File.expand_path("..", __dir__)
SRC = File.join(ROOT, "_server/comment")
WARN_ONLY = ARGV.delete("--nur-warnen")
SYNC = ARGV.delete("--sync")
HTACCESS = "Require all denied\n" # written by comment.php itself if missing

def hash_text(text) = Digest::SHA256.hexdigest(text.gsub("\r\n", "\n"))[0, 12]
def hash_file(path) = File.file?(path) ? hash_text(File.binread(path)) : nil

# file in the upload folder → [expected hash, required?]
EXPECTED = {
  "index.php" => [hash_file(File.join(SRC, "comment.php")), true],
  "mailtest.php" => [hash_file(File.join(SRC, "mailtest.php")), false], # optional, may be deleted after the mail check
  "data/.htaccess" => [hash_text(HTACCESS), true]
}.freeze

$ok = true
def report(where, name, have, (want, required))
  if have.nil?
    $ok = false if required
    puts "  #{name.ljust(15)} fehlt#{required ? ' ✗' : ' (optional)'}"
  elsif have == want
    puts "  #{name.ljust(15)} #{have} ✓"
  else
    $ok = false
    puts "  #{name.ljust(15)} #{have} ✗ – erwartet #{want}: #{where == :local ? 'neu kopieren (--sync)' : 'neu hochladen (unvollständig oder alter Stand)'}"
  end
end

puts "Repository: index.php = #{EXPECTED['index.php'][0]} (_server/comment/comment.php)"

if (folder = ARGV.first)
  if SYNC
    FileUtils.mkdir_p(File.join(folder, "data"))
    FileUtils.cp(File.join(SRC, "comment.php"), File.join(folder, "index.php"))
    FileUtils.cp(File.join(SRC, "mailtest.php"), File.join(folder, "mailtest.php")) if File.file?(File.join(folder, "mailtest.php"))
    File.write(File.join(folder, "data/.htaccess"), HTACCESS)
    %w[used rate comments].each do |d|
      FileUtils.mkdir_p(File.join(folder, "data", d))
      FileUtils.touch(File.join(folder, "data", d, ".keep")) unless d == "comments"
    end
    puts "Upload-Ordner aktualisiert (config.php und Kommentare unverändert)."
  end
  puts "Upload-Ordner #{folder}:"
  EXPECTED.each { |name, exp| report(:local, name, hash_file(File.join(folder, name)), exp) }
  unless File.file?(File.join(folder, "config.php"))
    $ok = false
    puts "  config.php      fehlt ✗ – Vorlage: _server/comment/config.example.php"
  end
end

endpoint = (YAML.safe_load_file(File.join(ROOT, "_config.yml"), aliases: true)["comments"] || {})["endpoint"].to_s.strip
if endpoint.empty?
  puts "Webspace: kein comments.endpoint in _config.yml – nichts zu prüfen"
else
  uri = URI(endpoint)
  uri.query = "action=version"
  puts "Webspace #{uri}:"
  begin
    res = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https", open_timeout: 10, read_timeout: 10) do |http|
      http.get(uri.request_uri, "User-Agent" => "comment-backend-check")
    end
    data = (JSON.parse(res.body) rescue nil)
    if !data.is_a?(Hash) || !data["files"].is_a?(Hash)
      $ok = false
      puts "  keine Dateiliste (HTTP #{res.code}) ✗ – index.php fehlt, ist unvollständig (PHP-Fehler) oder ein alter Stand ohne ?action=version"
    else
      EXPECTED.each { |name, exp| report(:live, name, data["files"][name], exp) }
      problems = Array(data["config_problems"])
      $ok = false unless problems.empty?
      puts "  config.php      #{problems.empty? ? 'in Ordnung ✓' : "✗ prüfen: #{problems.join(', ')}"}"
      puts "  PHP             #{data['php']}"
    end
  rescue StandardError => e
    $ok = false
    puts "  nicht erreichbar ✗ (#{e.class}: #{e.message})"
  end
end

if $ok
  puts "✓ Frontend und Backend passen zusammen."
else
  puts(WARN_ONLY ? "::warning::Kommentar-Endpunkt nicht auf dem Stand des Repositorys (siehe oben)" : "✗ Nicht auf demselben Stand.")
  exit 1 unless WARN_ONLY
end
