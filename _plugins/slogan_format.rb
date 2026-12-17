# frozen_string_literal: true

require "cgi"

# Liquid filter for one slogan line (_data/slogans.yml) – the same rules as assets/js/slogan-format.js:
# **bold** = highlighted (<span class="hl">, or another tag), [text](url) = link (only https://, http:// or "/…",
# anything else stays plain text). Used for the static first slogan in index.html and the list in the slogan editor.
#
#   {{ line | slogan_line }}          {{ line | slogan_line: "mark" }}
module SloganFormat
  LINK = /\[([^\]]+)\]\(([^)\s]+)\)/.freeze
  SAFE_HREF = %r{\A(https?://[^\s"'<>]+|/(?!/)[^\s"'<>]*)\z}.freeze # "//host" is another site

  # line → [[char, hl, href], …]
  def self.cells(line)
    out = []
    hl = false
    push = lambda do |text, href|
      i = 0
      while i < text.length
        if text[i] == "*" && text[i + 1] == "*"
          hl = !hl
          i += 2
          next
        end
        out << [text[i], hl, href]
        i += 1
      end
    end
    last = 0
    line = line.to_s
    line.to_enum(:scan, LINK).each do
      m = Regexp.last_match
      push.call(line[last...m.begin(0)], nil)
      push.call(m[1], m[2].match?(SAFE_HREF) ? m[2] : nil)
      last = m.end(0)
    end
    push.call(line[last..] || "", nil)
    out
  end

  def self.html(line, hl_tag = "span")
    cells = self.cells(line)
    html = +""
    i = 0
    while i < cells.length
      href = cells[i][2]
      if href
        external = href.start_with?("http")
        html << %(<a href="#{CGI.escapeHTML(href)}"#{external ? ' target="_blank" rel="noopener"' : ''}>)
      end
      while i < cells.length && cells[i][2] == href
        hl = cells[i][1]
        run = +""
        while i < cells.length && cells[i][2] == href && cells[i][1] == hl
          run << cells[i][0]
          i += 1
        end
        html << (hl ? %(<#{hl_tag} class="hl">#{CGI.escapeHTML(run)}</#{hl_tag}>) : CGI.escapeHTML(run))
      end
      html << "</a>" if href
    end
    html
  end

  module Filter
    def slogan_line(line, hl_tag = "span")
      SloganFormat.html(line, hl_tag.to_s.match?(/\A(span|mark)\z/) ? hl_tag.to_s : "span")
    end
  end
end

Liquid::Template.register_filter(SloganFormat::Filter)
