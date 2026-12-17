#!/usr/bin/env ruby
# frozen_string_literal: true

# Prüft die fertig gebaute Seite in _site/:
#   1. Tote interne Links (href, src, poster, srcset) und fehlende #Anker
#   2. Verwaiste Seiten: HTML-Seiten, die von der Startseite aus über Links nicht erreichbar sind
#      (außer Teamprofilen /team/<name>/ – die brauchen keine eingehenden Links)
#   3. Keine Geokoordinaten (EXIF-GPS/XMP) in Bildern unter assets/ (_scripts/check_geodaten.rb)
#   4. `theme:` im Front Matter und `default_theme:` in _config.yml nennen ein Theme aus _data/themes.yml
#   5. Optional (--extern): externe Links per HTTP prüfen
#
# Aufruf:  bundle exec jekyll build && ruby _scripts/check_site.rb [--extern]
# Exit-Code 1, wenn tote interne Links, verwaiste Seiten, Fotos mit Geokoordinaten oder unbekannte Themes gefunden wurden.

require "rbconfig"
require "set"
require "uri"
require "cgi"
require "net/http"
require "yaml"
require "json"

SITE = File.expand_path("../_site", __dir__)
# Host of this instance, from _config.yml url (a federated copy has its own; links to other instances are external)
HOST = URI.parse(YAML.load_file(File.expand_path("../_config.yml", __dir__))["url"].to_s).host.to_s.sub(/\Awww\./, "")
CHECK_EXTERNAL = ARGV.include?("--extern")

# Seiten, die absichtlich nicht verlinkt sein müssen
# /news/personal/ and /projects/personal/ are only linked while personal posts/projects exist (an instance may have none)
ORPHAN_OK = %w[/404.html /news/personal/ /projects/personal/].freeze
# Team profiles (/team/<name>/) need no incoming links: a person cannot link out to
# their own profile, and profiles are reached via /team/ or the people they work with.
# Profiles with not_in_team are missing from /team/ and may stay unlinked until a page mentions them.
ORPHAN_OK_PATTERN = %r{\A/team/[^/]+/\z}
# Pfade, die erst im CI entstehen (Pagefind-Index)
GENERATED_PREFIXES = %w[/pagefind/].freeze
# Pages whose #fragment is a JS route, not an HTML id (e.g. /todos/#<person>/<todo>)
HASH_ROUTES = %w[/todos/ /network/].freeze # /network/: #<node address> and #zeit:… (assets/js/netzwerk.js)

abort "#{SITE} fehlt – erst `bundle exec jekyll build` ausführen." unless Dir.exist?(SITE)

def url_path_for(file)
  rel = "/" + file.delete_prefix(SITE + "/")
  rel.sub(%r{(^|/)index\.html\z}, '\1')
end

def resolve(path)
  path = CGI.unescape(path)
  candidates = [path]
  candidates << File.join(path, "index.html") if path.end_with?("/") || File.extname(path).empty?
  candidates << "#{path}.html" if File.extname(path).empty?
  candidates.map { |c| File.join(SITE, c) }.find { |f| File.file?(f) }
end

def ids_in(html)
  html.scan(/\s(?:id|name)\s*=\s*["']([^"']+)["']/i).flatten.to_set
end

# Alle Verweise aus einer HTML-Datei holen
def refs_in(html)
  html = html.gsub(/<!--.*?-->/m, "")
  refs = html.scan(/\s(?:href|src|poster)\s*=\s*["']([^"']*)["']/i).flatten
  html.scan(/\ssrcset\s*=\s*["']([^"']*)["']/i).flatten.each do |set|
    refs.concat(set.split(",").map { |s| s.strip.split(/\s+/).first }.compact)
  end
  refs.map { |r| CGI.unescapeHTML(r.strip) }.reject(&:empty?)
end

pages = Dir.glob(File.join(SITE, "**", "*.html")).sort
html_of = pages.to_h { |f| [f, File.read(f, encoding: "UTF-8")] }
ids_of = Hash.new { |h, f| h[f] = ids_in(File.read(f, encoding: "UTF-8")) }
html_of.each { |f, h| ids_of[f] = ids_in(h) }

broken = Hash.new { |h, k| h[k] = [] }  # Seite -> [Problem]
links_from = Hash.new { |h, k| h[k] = Set.new } # Datei -> verlinkte HTML-Dateien
external = Hash.new { |h, k| h[k] = Set.new }   # URL -> Seiten
known_dead = Set.new                            # mit class="link-tot" markierte Links

html_of.each do |file, html|
  page = url_path_for(file)
  html.scan(/<a\s[^>]*>/i).grep(/class\s*=\s*["'][^"']*\blink-tot\b/i).each do |tag|
    known_dead << CGI.unescapeHTML(tag[/href\s*=\s*["']([^"']*)["']/i, 1].to_s.strip)
  end
  refs_in(html).each do |ref|
    next if ref.start_with?("#") && ref.length == 1
    next if ref =~ /\A(mailto|tel|javascript|data):/i

    begin
      uri = URI.parse(ref)
    rescue URI::InvalidURIError
      broken[page] << "ungültige URL: #{ref}"
      next
    end

    if uri.host && uri.host.sub(/\Awww\./, "") != HOST
      external[ref] << page if %w[http https].include?(uri.scheme)
      next
    end

    path = uri.path.to_s
    path = File.join(File.dirname(page.end_with?("/") ? page + "x" : page), path) unless path.empty? || path.start_with?("/")
    path = File.expand_path(path, "/") + (path.end_with?("/") && path != "/" ? "/" : "") unless path.empty?
    target = path.empty? ? file : resolve(path)

    if target.nil?
      next if GENERATED_PREFIXES.any? { |p| path.start_with?(p) }
      broken[page] << "fehlt: #{ref}"
      next
    end

    if uri.fragment && !uri.fragment.empty? && target.end_with?(".html") && !HASH_ROUTES.include?(url_path_for(target))
      frag = CGI.unescape(uri.fragment)
      # #diashow-N (assets/js/diashow.js) opens the slideshow at photo N – fine wherever the page has one (id="diashow")
      frag = "diashow" if frag =~ /\Adiashow-\d+\z/
      # #bearbeiten / #edit (_includes/edit-buttons.html) opens the edit form – fine wherever the page has the ✏️ button
      next if %w[bearbeiten edit].include?(frag) && html_of.fetch(target) { File.read(target, encoding: "UTF-8") }.include?("data-edit-open")
      broken[page] << "Anker fehlt: #{ref}" unless ids_of[target].include?(frag)
    end

    links_from[file] << target if target.end_with?(".html") && target != file
  end
end

# Erreichbarkeit ab der Startseite (Menü + alle Links)
start = File.join(SITE, "index.html")
reachable = Set[start]
queue = [start]
until queue.empty?
  links_from[queue.shift].each { |t| queue << t if reachable.add?(t) }
end

linked_anywhere = links_from.values.reduce(Set.new, :|)
# redirect pages for old addresses (layout weiterleitung) are meant to be unlinked
redirect = ->(f) { File.read(f, 2000).include?('http-equiv="refresh"') }
orphans = pages.reject { |f| reachable.include?(f) || ORPHAN_OK.include?(url_path_for(f)) || url_path_for(f).match?(ORPHAN_OK_PATTERN) || redirect.call(f) }

# --- Ausgabe ---
ok = true
puts "Geprüft: #{pages.size} HTML-Seiten"

if broken.empty?
  puts "✓ Keine toten internen Links"
else
  ok = false
  puts "\n✗ Tote interne Links (#{broken.values.sum(&:size)}):"
  broken.sort.each do |page, probs|
    puts "  #{page}"
    probs.uniq.each { |p| puts "    - #{p}" }
  end
end

if orphans.empty?
  puts "✓ Alle Seiten sind von der Startseite aus erreichbar"
else
  ok = false
  puts "\n✗ Nicht von der Startseite erreichbar (#{orphans.size}):"
  orphans.each do |f|
    note = linked_anywhere.include?(f) ? " (nur von anderen verwaisten Seiten verlinkt)" : " (nirgends verlinkt)"
    puts "  #{url_path_for(f)}#{note}"
  end
end

ok = false unless system(RbConfig.ruby, File.expand_path("check_geodaten.rb", __dir__))

# Themes: an unknown id would silently fall back to the default look (_layouts/default.html)
root = File.expand_path("..", __dir__)
theme_ids = YAML.safe_load(File.read(File.join(root, "_data/themes.yml"))).map { |t| t["id"] }
bad_themes = []
config_theme = YAML.safe_load(File.read(File.join(root, "_config.yml")))["default_theme"]
bad_themes << "_config.yml: default_theme: #{config_theme}" if config_theme && !theme_ids.include?(config_theme)
skip_dirs = %r{\A(_site|vendor|node_modules|_tests|_logo|_pr-vorschau|\.git)/}
Dir.glob("**/*.{md,html}", base: root).reject { |f| f.match?(skip_dirs) }.each do |f|
  head = File.read(File.join(root, f), 8000)
  fm = head[/\A---\s*\n(.*?)\n---/m, 1] or next
  value = fm[/^theme:[ \t]*([^#\n]*)/, 1]&.strip&.delete("\"'")
  next if value.nil? || value.empty?
  bad_themes << "#{f}: theme: #{value}" unless theme_ids.include?(value)
end
if bad_themes.empty?
  puts "✓ Alle Themes bekannt (#{theme_ids.join(', ')})"
else
  ok = false
  puts "\n✗ Unbekannte Themes (erlaubt: #{theme_ids.join(', ')} – siehe _data/themes.yml):"
  bad_themes.each { |b| puts "  #{b}" }
end

# Every generated JSON file must parse (graph.json, search index, meta_graph.json … are read by scripts and other sites)
bad_json = Dir.glob("**/*.json", base: SITE).reject { |f| f.start_with?("pagefind/") }.filter_map do |f|
  JSON.parse(File.read(File.join(SITE, f)))
  nil
rescue JSON::ParserError => e
  "/#{f}: #{e.message.lines.first.strip[0, 160]}"
end
if bad_json.empty?
  puts "✓ Alle JSON-Dateien gültig"
else
  ok = false
  puts "\n✗ Ungültige JSON-Dateien:"
  bad_json.each { |b| puts "  #{b}" }
end

if CHECK_EXTERNAL
  marked = external.keys.select { |u| known_dead.include?(u) }
  to_check = external.keys - marked
  puts "\nExterne Links prüfen (#{to_check.size}, dazu #{marked.size} als tot markiert 🪦) …"
  dead = {}
  to_check.each_slice(8) do |slice|
    slice.map do |url|
      Thread.new do
        uri = URI.parse(url)
        code = nil
        3.times do
          http = Net::HTTP.new(uri.host, uri.port)
          http.use_ssl = uri.scheme == "https"
          http.open_timeout = http.read_timeout = 15
          req = Net::HTTP::Get.new(uri.request_uri, "User-Agent" => "Mozilla/5.0 (#{HOST} link check)")
          res = http.request(req)
          code = res.code.to_i
          break unless [301, 302, 303, 307, 308].include?(code) && res["location"]
          uri = URI.join(uri.to_s, res["location"])
        end
        dead[url] = code.to_s if code.nil? || code >= 400
      rescue StandardError => e
        dead[url] = e.class.name
      end
    end.each(&:join)
  end
  if dead.empty?
    puts "✓ Alle externen Links erreichbar"
  else
    puts "! Externe Links mit Problemen (#{dead.size}) – 403/429 sind oft nur Bot-Sperren:"
    dead.sort.each { |url, code| puts "  [#{code}] #{url}\n      auf: #{external[url].to_a.sort.join(', ')}" }
  end
end

exit(ok ? 0 : 1)
