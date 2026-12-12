(function () {
  var base = document.currentScript.src.replace(/loader\.js.*$/, '');
  function load(file, next) {
    var script = document.createElement('script');
    script.src = base + file + '?v=chat-ui-3';
    script.onload = next;
    document.body.appendChild(script);
  }
  load('config.js', function () {
    window.AI_WIDGET_CONFIG.apiEndpoint = new URL('../../api/chat.php', base).href;
    window.AI_WIDGET_CONFIG.avatarUrl = new URL('../img/dilg-logo.png', base).href;
    load('faq.js', function () { load('widget.js'); });
  });
})();
