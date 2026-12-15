# Approved public comments for „💬 Frage oder Kommentar?“, fetched once per build from the comment endpoint
# (`comments.endpoint` in _config.yml, `?action=export`, see _server/comment/comment.php and COMMENTS.md).
#
# Result: site.data["comments_public"] = { "<page uuid>" => [ { "id", "name", "message", "date" }, … ] }
# _includes/comment-count.html shows the number at the top of a page, _includes/comment-button.html lists them
# in the dialog – as static HTML, so visitors' browsers make no request to the endpoint just by opening a page.
#
# IFSMB_OFFLINE=1 skips fetching (no comments shown). IFSMB_COMMENTS_JSON=<file> reads the export from a file
# instead (tests, previews). An unreachable endpoint only gives a warning; the build goes on without comments.
require "json"
require "net/http"
require "uri"

module CommentsPublic
  module_function

  def fetch(endpoint)
    uri = URI(endpoint)
    uri.query = URI.encode_www_form((URI.decode_www_form(uri.query || "") + [["action", "export"]]))
    res = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https", open_timeout: 5, read_timeout: 10) do |http|
      http.get(uri.request_uri, "Accept" => "application/json")
    end
    raise "HTTP #{res.code}" unless res.is_a?(Net::HTTPSuccess)
    res.body.to_s.dup.force_encoding("UTF-8")
  end

  # only well-formed entries; text stays plain (escaped in Liquid)
  def clean(data)
    pages = data.is_a?(Hash) ? data["pages"] : nil
    return {} unless pages.is_a?(Hash)
    pages.each_with_object({}) do |(uuid, list), out|
      next unless uuid.to_s.match?(/\A[0-9a-f-]{36}\z/) && list.is_a?(Array)
      items = list.select { |c| c.is_a?(Hash) && c["id"].is_a?(String) && c["message"].is_a?(String) && c["date"].is_a?(String) }
                  .map { |c| { "id" => c["id"], "name" => c["name"].to_s, "message" => c["message"], "date" => c["date"] } }
      out[uuid] = items unless items.empty?
    end
  end
end

Jekyll::Hooks.register :site, :post_read do |site|
  site.data["comments_public"] = {}
  endpoint = site.config.dig("comments", "endpoint").to_s.strip
  file = ENV["IFSMB_COMMENTS_JSON"].to_s
  begin
    body = if !file.empty? then File.read(file)
           elsif endpoint.empty? || ENV["IFSMB_OFFLINE"] == "1" then nil
           else CommentsPublic.fetch(endpoint)
           end
    if body
      site.data["comments_public"] = CommentsPublic.clean(JSON.parse(body))
      n = site.data["comments_public"].values.sum(&:size)
      Jekyll.logger.info "Kommentare:", "#{n} freigegebene auf #{site.data['comments_public'].size} Seiten"
    end
  rescue StandardError => e
    Jekyll.logger.warn "Kommentare:", "nicht geladen (#{e.class}: #{e.message}) – Seiten ohne Kommentare gebaut"
  end
end
