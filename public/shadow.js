// runs in the page: tells the content script about new shadow roots, nothing else announces them
{
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function attachShadow(init) {
    const root = attach.call(this, init);
    this.dispatchEvent(new CustomEvent("dark-mode-shadow"));
    return root;
  };
}
