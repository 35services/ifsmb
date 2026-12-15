#!/usr/bin/env ruby
# frozen_string_literal: true

# Checks the HTTP API of the comment endpoint against its description _server/comment/api.yml:
#
# 1. consistency: api_version (semantic versioning) = COMMENT_API_VERSION in comment.php, and CHANGELOG.md next to it
#    has a section for it
# 2. backwards compatibility with the description on another commit (default origin/main): an action or a response
#    field removed, a response type widened, a request field newly required or shorter … needs a new MAJOR version;
#    any other change of the API needs at least a new version
# 3. contract: starts comment.php with PHP's built-in server and a test config, calls every action (challenge,
#    comments, version, a real submit with solved proof of work, approval via the link from the mail, errors) and
#    checks each answer against the schema – nothing missing, nothing undocumented
#
#   ruby _scripts/check_comment_api.rb                       # all three, compared with origin/main
#   ruby _scripts/check_comment_api.rb --base <ref>          # compare with another commit/branch/tag
#   ruby _scripts/check_comment_api.rb --base-file <api.yml> # compare with a file
#   ruby _scripts/check_comment_api.rb --no-contract         # without PHP
#
# Messages are German (shown to editors); exit code 1 on any problem. Described in COMMENTS.md („API und Versionen“).
require "digest"
require "fileutils"
require "json"
require "net/http"
require "open3"
require "socket"
require "tmpdir"
require "uri"
require "yaml"

ROOT = File.expand_path("..", __dir__)
DIR = File.join(ROOT, "_server/comment")
SPEC_PATH = "_server/comment/api.yml"

args = ARGV.dup
base_ref = (i = args.index("--base")) ? args[i + 1] : "origin/main"
base_file = (i = args.index("--base-file")) ? args[i + 1] : nil
contract = !args.include?("--no-contract")

$problems = []
def problem(msg) = ($problems << msg; puts "  ✗ #{msg}")
def ok(msg) = puts("  ✓ #{msg}")

spec = YAML.safe_load_file(File.join(ROOT, SPEC_PATH))
version = spec["api_version"].to_s
semver = ->(v) { v.to_s.split(".").map(&:to_i) }

# ---------------------------------------------------------------- 1. consistency
puts "1. Version #{version}"
problem("api_version „#{version}“ ist keine Version wie 2.0.0") unless version.match?(/\A\d+\.\d+\.\d+\z/)
const = File.read(File.join(DIR, "comment.php"))[/const COMMENT_API_VERSION = '([^']*)'/, 1]
const == version ? ok("COMMENT_API_VERSION in comment.php = #{const}") : problem("COMMENT_API_VERSION in comment.php ist #{const.inspect}, api.yml sagt #{version}")
changelog = File.read(File.join(DIR, "CHANGELOG.md")) rescue ""
changelog.include?("## [#{version}]") ? ok("CHANGELOG.md hat einen Abschnitt [#{version}]") : problem("_server/comment/CHANGELOG.md: Abschnitt „## [#{version}]“ fehlt")

# ---------------------------------------------------------------- 2. backwards compatibility
puts "2. Rückwärtskompatibel?"
base_text =
  if base_file
    File.read(base_file)
  else
    out, status = Open3.capture2e("git", "-C", ROOT, "show", "#{base_ref}:#{SPEC_PATH}")
    status.success? ? out : nil
  end

def types(schema) = Array(schema["type"] || (schema["enum"] ? schema["enum"].map { |v| v.nil? ? "null" : { true => "boolean", false => "boolean" }[v] || v.class.name.downcase } : []))

# response schemas: a client written for `old` must still understand `new`
def compare_response(old, new, path, breaks)
  return breaks << "#{path}: Schema fehlt" if new.nil?

  widened = types(new) - types(old)
  breaks << "#{path}: neuer Typ #{widened.join(', ')} (bisher #{types(old).join(', ')})" unless widened.empty? || types(old).empty?
  if old["enum"] && (!new["enum"] || !(new["enum"] - old["enum"]).empty?)
    breaks << "#{path}: Werte #{(Array(new['enum']) - old['enum']).inspect} neu"
  end
  (old["properties"] || {}).each do |name, sub|
    np = (new["properties"] || {})[name]
    if np.nil?
      breaks << "#{path}.#{name} entfernt"
      next
    end
    breaks << "#{path}.#{name} ist nicht mehr immer da (required)" if Array(old["required"]).include?(name) && !Array(new["required"]).include?(name)
    compare_response(sub, np, "#{path}.#{name}", breaks)
  end
  compare_response(old["items"], new["items"], "#{path}[]", breaks) if old["items"]
end

def strip_docs(x)
  case x
  when Hash then x.reject { |k, _| %w[description since].include?(k) }.transform_values { |v| strip_docs(v) }
  when Array then x.map { |v| strip_docs(v) }
  else x
  end
end

if base_text.nil?
  ok("keine frühere Beschreibung (#{base_ref}) – nichts zu vergleichen")
else
  base = YAML.safe_load(base_text)
  bv = base["api_version"].to_s
  breaks = []
  base["actions"].each do |name, old|
    new = spec["actions"][name]
    if new.nil?
      breaks << "Aktion „#{name}“ entfernt"
      next
    end
    gone = Array(old["method"]) - Array(new["method"])
    breaks << "#{name}: Methode #{gone.join(', ')} entfernt" unless gone.empty?
    breaks << "#{name}: verlangt jetzt eine erlaubte Herkunft" if old["origin"] == "none" && new["origin"] == "required"
    breaks << "#{name}: anderer content_type" if old["content_type"] != new["content_type"]
    compare_response(old["response"], new["response"], name, breaks) if old["response"]
    (new["request"] || {}).each do |field, nf|
      of = (old["request"] || {})[field]
      breaks << "#{name}: Feld „#{field}“ ist jetzt Pflicht" if nf["required"] && !(of && of["required"])
      next unless of

      breaks << "#{name}: Feld „#{field}“ kürzer (#{of['maxLength']} → #{nf['maxLength']})" if nf["maxLength"].to_i < of["maxLength"].to_i
      breaks << "#{name}: Feld „#{field}“ mit anderem Muster" if of["pattern"] != nf["pattern"]
    end
  end
  (base.dig("errors", "codes") || {}).each do |code, oc|
    nc = spec.dig("errors", "codes", code)
    breaks << "Fehler „#{code}“: anderer HTTP-Status" if nc && Array(nc["status"]) != Array(oc["status"])
  end
  changed = strip_docs(base.except("api_version")) != strip_docs(spec.except("api_version"))

  if breaks.empty?
    ok("nichts entfernt oder verschärft gegenüber #{base_file || base_ref} (#{bv})")
  else
    puts "  nicht rückwärtskompatibel gegenüber #{base_file || base_ref} (#{bv}):"
    breaks.each { |b| puts "    – #{b}" }
    if semver.(version)[0] > semver.(bv)[0]
      ok("neue Hauptversion #{version} (vorher #{bv}) – erlaubt, im CHANGELOG beschreiben")
    else
      problem("Hauptversion erhöhen (#{bv} → #{semver.(bv)[0] + 1}.0.0) oder kompatibel bleiben")
    end
  end
  if changed && (semver.(version) <=> semver.(bv)) != 1
    problem("API geändert, aber api_version nicht erhöht (#{bv})")
  elsif changed
    ok("API geändert, Version erhöht (#{bv} → #{version})")
  else
    ok("API unverändert")
  end
end

# ---------------------------------------------------------------- 3. contract
def validate(value, schema, path = "$")
  errs = []
  t = types(schema)
  actual = case value
           when nil then "null"
           when true, false then "boolean"
           when Integer then "integer"
           when Float then "number"
           when String then "string"
           when Array then "array"
           when Hash then "object"
           end
  return ["#{path}: #{actual} statt #{t.join('/')}"] unless t.empty? || t.include?(actual) || (actual == "integer" && t.include?("number"))
  errs << "#{path}: #{value.inspect} nicht in #{schema['enum'].inspect}" if schema["enum"] && !schema["enum"].include?(value)
  errs << "#{path}: #{value.inspect} passt nicht zu /#{schema['pattern']}/" if schema["pattern"] && value.is_a?(String) && !value.match?(Regexp.new(schema["pattern"]))
  errs << "#{path}: kleiner als #{schema['minimum']}" if schema["minimum"] && value.is_a?(Numeric) && value < schema["minimum"]
  if value.is_a?(Hash)
    Array(schema["required"]).each { |k| errs << "#{path}.#{k} fehlt" unless value.key?(k) }
    props = schema["properties"] || {}
    value.each do |k, v|
      if props[k]
        errs.concat(validate(v, props[k], "#{path}.#{k}"))
      elsif schema["additionalProperties"] == false
        errs << "#{path}.#{k} ist nicht beschrieben"
      elsif schema["additionalProperties"].is_a?(Hash)
        errs.concat(validate(v, schema["additionalProperties"], "#{path}.#{k}"))
      end
    end
  end
  value.each_with_index { |v, i| errs.concat(validate(v, schema["items"], "#{path}[#{i}]")) } if value.is_a?(Array) && schema["items"]
  errs
end

if contract
  puts "3. Vertrag: laufendes Skript ↔ api.yml"
  php = ENV.fetch("PHP", "php")
  if !system(php, "-v", out: File::NULL, err: File::NULL)
    problem("php nicht gefunden – mit --no-contract überspringen")
  else
    Dir.mktmpdir("comment-api-") do |tmp|
      FileUtils.cp(File.join(DIR, "comment.php"), File.join(tmp, "index.php"))
      origin = "https://example.org"
      File.write(File.join(tmp, "config.php"), <<~PHP)
        <?php return ['to' => ['a@example.org', 'b@example.org'], 'from' => 'website@example.org',
          'allowed_origins' => ['#{origin}'], 'secret' => '#{'s' * 64}', 'difficulty' => 6, 'min_seconds' => 1,
          'transport' => 'log', 'rate_limit' => 50];
      PHP
      port = TCPServer.open("127.0.0.1", 0) { |s| s.addr[1] }
      pid = spawn(php, "-S", "127.0.0.1:#{port}", "-t", tmp, out: File::NULL, err: File::NULL)
      begin
        50.times do
          TCPSocket.new("127.0.0.1", port).close
          break
        rescue StandardError
          sleep 0.1
        end
        http = Net::HTTP.new("127.0.0.1", port)
        call = lambda do |method, query, origin: nil, form: nil|
          path = "/" + (query.empty? ? "" : "?" + URI.encode_www_form(query))
          req = method == :get ? Net::HTTP::Get.new(path) : Net::HTTP::Post.new(path)
          req["Origin"] = origin if origin
          req.set_form_data(form) if form
          res = http.request(req)
          [res.code.to_i, res.body, res["Content-Type"].to_s]
        end
        error_schema = spec["errors"]["schema"]
        codes = spec["errors"]["codes"]
        expect = lambda do |label, status, body, schema|
          data = JSON.parse(body) rescue nil
          errs = data.nil? ? ["keine JSON-Antwort: #{body[0, 80].inspect}"] : validate(data, schema)
          errs.empty? ? ok("#{label} (HTTP #{status})") : problem("#{label}: #{errs.join('; ')}")
          data
        end
        expect_error = lambda do |label, status, body, code|
          data = expect.(label, status, body, error_schema)
          problem("#{label}: Fehler #{data && data['error'].inspect} statt „#{code}“") if data && data["error"] != code
          problem("#{label}: Fehlercode „#{code}“ nicht beschrieben") unless codes[code]
          problem("#{label}: HTTP #{status} passt nicht zu #{codes[code]['status'].inspect}") if codes[code] && !Array(codes[code]["status"]).include?(status)
        end
        act = spec["actions"]

        s, b, = call.(:get, { action: "challenge" })
        expect_error.("challenge ohne Herkunft", s, b, "origin")
        s, b, = call.(:get, { action: "challenge" }, origin: origin)
        ch = expect.("challenge", s, b, act["challenge"]["response"])
        page_uuid = "00000000-0000-4000-8000-000000000001"
        s, b, = call.(:get, { action: "comments", uuid: page_uuid }, origin: origin)
        expect.("comments (leer)", s, b, act["comments"]["response"])
        s, b, = call.(:get, { action: "comments", uuid: "../x" }, origin: origin)
        expect_error.("comments mit falscher uuid", s, b, "invalid")
        s, b, = call.(:get, { action: "version" })
        v = expect.("version (ohne Herkunft)", s, b, act["version"]["response"])
        problem("version: api #{v['api']} ≠ api.yml #{version}") if v && v["api"] != version
        problem("version: config_problems #{v['config_problems'].inspect} mit gültiger Test-Konfiguration") if v && !v["config_problems"].empty?
        s, b, = call.(:get, { action: "gibt-es-nicht" }, origin: origin)
        expect_error.("unbekannte Aktion", s, b, "invalid")

        # a real comment: solve the proof of work like comment.js
        if ch
          nonce = (0..).find do |n|
            d = Digest::SHA256.digest("#{ch['challenge']}:#{n}")
            bits = d.unpack1("B*")
            bits.start_with?("0" * ch["difficulty"])
          end
          sleep 1.2 # min_seconds
          form = { "challenge" => ch["challenge"], "nonce" => nonce.to_s, "message" => "Vertragstest",
                   "name" => "API", "page" => "#{origin}/seite/", "uuid" => page_uuid, "publish" => "1" }
          s, b, = call.(:post, {}, origin: origin, form: form)
          expect.("submit", s, b, act["submit"]["response"])
          s, b, = call.(:post, {}, origin: origin, form: form)
          expect_error.("submit mit derselben Aufgabe", s, b, "expired")
          log = File.read(File.join(tmp, "data/mail.log")) rescue ""
          approve = log[/Freigeben: (\S+)/, 1]
          if approve
            q = URI(approve).query
            s, b, type = call.(:get, URI.decode_www_form(q).to_h)
            s == 200 && type.start_with?("text/html") ? ok("moderate GET (HTML, HTTP 200)") : problem("moderate GET: HTTP #{s}, #{type}")
            s, = call.(:post, URI.decode_www_form(q).to_h)
            s == 200 ? ok("moderate POST (freigegeben)") : problem("moderate POST: HTTP #{s}")
            s, b, = call.(:get, URI.decode_www_form(q.sub(/sig=[^&]+/, "sig=falsch")).to_h)
            s == 403 ? ok("moderate mit falscher Signatur (HTTP 403)") : problem("moderate mit falscher Signatur: HTTP #{s}")
            s, b, = call.(:get, { action: "comments", uuid: page_uuid }, origin: origin)
            list = expect.("comments (ein freigegebener)", s, b, act["comments"]["response"])
            problem("comments: erwartet 1 Kommentar, bekommen #{list['comments'].size}") if list && list["comments"].size != 1
          else
            problem("submit: keine Mail mit Freigabe-Link im Protokoll")
          end
        end
      ensure
        Process.kill("TERM", pid) rescue nil
        Process.wait(pid) rescue nil
      end
    end
  end
end

puts
if $problems.empty?
  puts "✓ API #{version}: Beschreibung, Changelog, Kompatibilität und Vertrag stimmen."
else
  puts "✗ #{$problems.size} Problem(e) – siehe oben."
  exit 1
end
