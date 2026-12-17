# frozen_string_literal: true

# Projects and devices no longer have inline `updates:` (#335): every update is a post in _posts/ with the resource in
# `linked` (and the project's `event_tag` in `tags`) – it then shows up under "Stand / Updates", in the feed and in
# the slideshow. An `updates:` that comes back (old draft, old Pages CMS form) stops the build with that hint.
Jekyll::Hooks.register :site, :post_read do |site|
  site.collections.each_value do |coll|
    coll.docs.each do |doc|
      next unless doc.data.key?('updates')

      raise Jekyll::Errors::FatalException,
            "#{doc.relative_path}: `updates:` gibt es nicht mehr – jedes Update bitte als Beitrag in _posts/ " \
            "mit `linked: [#{doc.url}]` anlegen (bei Projekten zusätzlich das event_tag in `tags`)."
    end
  end
end
