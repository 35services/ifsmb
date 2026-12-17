# Expected version of the comment endpoint (_server/comment/comment.php): the first 12 hex digits of SHA-256 over the
# file with normalised line endings – the same formula as endpoint_version() in comment.php and
# _scripts/check_comment_backend.rb. Stored as site.config["comments"]["version"]; _includes/comment-button.html puts
# it on the form, assets/js/comment.js compares it with the "version" the endpoint sends with the comment list and
# warns in the browser console if the uploaded script is older or newer than the site.
require "digest"

module CommentVersion
  def self.of(path)
    return nil unless File.file?(path)

    Digest::SHA256.hexdigest(File.binread(path).gsub("\r\n", "\n"))[0, 12]
  end
end

Jekyll::Hooks.register :site, :after_init do |site|
  version = CommentVersion.of(File.join(site.source, "_server", "comment", "comment.php"))
  site.config["comments"] = (site.config["comments"] || {}).merge("version" => version) if version
end
