# frozen_string_literal: true

# Slideshow of a resource (_includes/diashow-knopf.html, assets/js/diashow.js): every photo of the POSTS that belong
# to a project, event, device, person, partner, challenge or press release – oldest post first. Only photos of posts:
# photos of linked devices, projects etc. are not part of it. Encrypted posts are left out.
#
# A post belongs to a resource when
#   - `linked` of the post names the resource, or `linked` of the resource names the post (either direction),
#   - its `tags` contain the resource's `event_tag` (projects, events),
#   - team member: the post's `author` is the person,
#   - partner: the post's `partners` contain the partner's name.
#
# Sets data["diashow"] = [{ "src", "alt", "post", "url", "date" }, …] on each resource (empty: no button). Photos come
# from the post's Markdown (![alt](/assets/images/…)) and its title image (`image`), without -social/-600w; the alt
# text is the caption.
module Diashow
  IMG_RE = %r{!\[([^\]]*)\]\((/assets/images/[^)\s]+\.(?:jpe?g|png|webp|gif))\)}i.freeze
  COLLECTIONS = %w[projects events equipment team challenges press].freeze

  module_function

  def list(value)
    Array(value).flatten.compact.map(&:to_s)
  end

  def norm(url)
    u = url.to_s.sub(%r{\Ahttps?://[^/]+}, '').sub(/[#?].*\z/, '')
    u.end_with?('/') ? u : "#{u}/"
  end

  def photos(post)
    out = []
    post.content.to_s.scan(IMG_RE) { |alt, src| out << [src, alt] }
    img = post.data['image'].to_s
    out.unshift([img, post.data['image_alt'] || post.data['title']]) if img.start_with?('/assets/images/') && !img.end_with?('.svg')
    out.reject { |src, _| src =~ /-(social|600w)\.[a-z]+\z/i }.uniq { |src, _| src }
  end

  def slides(posts)
    posts.sort_by(&:date).flat_map do |p|
      photos(p).map do |src, alt|
        { 'src' => src, 'alt' => alt.to_s.strip, 'post' => p.data['title'].to_s, 'url' => p.url, 'date' => p.date.strftime('%d.%m.%Y') }
      end
    end
  end

  # posts of one resource: url (its address), data (its front matter, may be {}), extra (a block: post → true)
  def posts_for(posts, url, data, &extra)
    url = norm(url)
    from_resource = list(data['linked']).map { |u| norm(u) }
    tag = data['event_tag'].to_s
    posts.select do |p|
      list(p.data['linked']).map { |u| norm(u) }.include?(url) ||
        from_resource.include?(norm(p.url)) ||
        (!tag.empty? && list(p.data['tags']).include?(tag)) ||
        (extra && extra.call(p))
    end
  end

  def build(site)
    posts = site.posts.docs.reject { |p| p.data['encrypted'] }
    COLLECTIONS.each do |name|
      site.collections[name]&.docs&.each do |doc|
        slug = doc.data['slug'] || File.basename(doc.path, '.*')
        mine = posts_for(posts, doc.url, doc.data) do |p|
          name == 'team' && list(p.data['author']).include?(slug)
        end
        doc.data['diashow'] = slides(mine)
      end
    end
    # partners: their own pages (page: in _data/partners.yml) or the generated ones (_plugins/partner_pages.rb)
    pages = site.pages.each_with_object({}) { |pg, h| h[norm(pg.url)] = pg }
    Array(site.data['partners']).each do |pt|
      next unless pt.is_a?(Hash) && !pt['name'].to_s.strip.empty?

      url = pt['page'].to_s.strip.empty? ? "/partners/#{Jekyll::Utils.slugify(pt['name'], mode: 'latin')}/" : pt['page']
      page = pages[norm(url)]
      next unless page

      mine = posts_for(posts, url, page.data) { |p| list(p.data['partners']).include?(pt['name']) }
      page.data['diashow'] = slides(mine)
    end
  end
end

Jekyll::Hooks.register :site, :pre_render do |site|
  Diashow.build(site)
end

# /network/fotos.json: every photo of every (not encrypted) post with the post's date – the network view's timeline
# builds its slideshow for a month, a week or a dragged range from it (assets/js/netzwerk.js).
module Diashow
  class FotosJson < Jekyll::Generator
    priority :low

    def generate(site)
      posts = site.posts.docs.reject { |p| p.data['encrypted'] }
      list = posts.sort_by(&:date).flat_map do |p|
        Diashow.photos(p).map do |src, alt|
          { 'src' => src, 'alt' => alt.to_s.strip, 'post' => p.data['title'].to_s, 'url' => p.url,
            'date' => p.date.strftime('%d.%m.%Y'), 'day' => p.date.strftime('%Y-%m-%d') }
        end
      end
      page = Jekyll::PageWithoutAFile.new(site, site.source, 'network', 'fotos.json')
      page.content = JSON.generate({ 'format' => 'ifsmb-fotos', 'version' => 1, 'photos' => list })
      page.data['layout'] = nil
      page.data['sitemap'] = false
      site.pages << page
    end
  end
end
