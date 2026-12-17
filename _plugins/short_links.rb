# Short links: a page can also be reachable at /s/<code>/.
#
#   `short_link: <code>` in the front matter (letters, digits, - and _; stored lowercase),
#   e.g. `short_link: ktg` → /s/ktg/. Pages without it get no short link – there are no automatic codes.
#
# For every code this generator adds a redirect page (layout `weiterleitung`, `short_link: true`) and sets
# `short_url` on the page itself, so layouts can show it (_includes/microdata-info.html).
#
# A code may be used only once (case-insensitive) and must not be an existing page → build error naming the files.
require "set"

module IfsmbShortLinks
  PREFIX = "/s/".freeze
  CODE = /\A[a-z0-9][a-z0-9_-]{0,63}\z/

  class Generator < Jekyll::Generator
    safe true
    priority :low # after partner_pages.rb and the feed generators, before alte_adressen.rb (:lowest)

    def generate(site)
      sources = site.pages.dup
      site.collections.each_value { |c| sources.concat(c.docs) if c.write? }
      sources.reject! { |s| s.data["layout"] == "weiterleitung" }

      taken = {} # code => source
      chosen(sources).each do |code, s|
        if (other = taken[code])
          raise Jekyll::Errors::FatalException,
                "Kurzlink /s/#{code}/ ist doppelt vergeben: #{path(other)} und #{path(s)} – bitte bei einem `short_link` ändern."
        end
        taken[code] = s
      end

      urls = site.pages.map(&:url).to_set
      taken.each do |code, s|
        url = "#{PREFIX}#{code}/"
        if urls.include?(url)
          raise Jekyll::Errors::FatalException, "Kurzlink #{url} (#{path(s)}) ist schon eine eigene Seite."
        end

        s.data["short_url"] = url
        site.pages << redirect(site, code, s)
      end
    end

    private

    def path(s)
      s.respond_to?(:relative_path) ? s.relative_path : s.url
    end

    # [code, source] for every page with `short_link`, sorted by path (stable error messages)
    def chosen(sources)
      sources.filter_map do |s|
        raw = s.data["short_link"]
        next if raw.nil? || raw.to_s.strip.empty?

        code = raw.to_s.strip.downcase.delete_prefix(PREFIX).delete_prefix("/").delete_suffix("/")
        unless CODE.match?(code)
          raise Jekyll::Errors::FatalException,
                "Kurzlink „#{raw}“ in #{path(s)}: nur Buchstaben, Ziffern, - und _ (höchstens 64 Zeichen)."
        end
        [code, s]
      end.sort_by { |_, s| path(s) }
    end

    def redirect(site, code, s)
      page = Jekyll::PageWithoutAFile.new(site, site.source, "s/#{code}", "index.html")
      page.data.merge!(
        "layout" => "weiterleitung",
        "target" => s.url,
        "target_title" => s.data["title"],
        "short_link" => true,
        "search" => false,
        "sitemap" => false
      )
      page.content = ""
      page
    end
  end
end
