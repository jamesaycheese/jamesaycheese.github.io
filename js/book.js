/* Kai the AI Boy: book promotion on every page.
   When Amazon sends the book's link, paste it between the quotes below.
   That one change switches every "Coming soon" label on the site to a
   "Buy on Amazon" button and brings the top banner back for visitors
   who had closed it. */
var KAI_BOOK = {
  amazonUrl: '',   // for example 'https://www.amazon.com/dp/XXXXXXXXXX'
  price: '$15.70'
};

(function () {
  var live = /^https:\/\//.test(KAI_BOOK.amazonUrl);
  var state = live ? 'live' : 'soon';
  var script = document.currentScript;
  var base = script ? script.getAttribute('src').replace(/js\/book\.js.*$/, '') : '';
  var bookPage = base + 'book.html';

  document.documentElement.setAttribute('data-book', state);

  function setUp() {
    document.querySelectorAll('[data-book-buy]').forEach(function (a) {
      if (live) {
        a.href = KAI_BOOK.amazonUrl;
        a.target = '_blank';
        a.rel = 'noopener';
        a.hidden = false;
      } else {
        a.hidden = true;
      }
    });
    document.querySelectorAll('[data-book-soon]').forEach(function (el) { el.hidden = live; });
    document.querySelectorAll('[data-book-live]').forEach(function (el) { el.hidden = !live; });
    document.querySelectorAll('[data-share]').forEach(function (b) {
      b.addEventListener('click', function () {
        var url = new URL(bookPage, location.href).href;
        var data = { title: 'Kai the AI Boy and the House Price Line', text: 'A picture book that shows kids aged 5 to 8 how AI learns.', url: url };
        if (navigator.share) { navigator.share(data).catch(function () {}); return; }
        if (navigator.clipboard) {
          navigator.clipboard.writeText(url).then(function () {
            var old = b.textContent; b.textContent = 'Link copied'; setTimeout(function () { b.textContent = old; }, 1800);
          });
        }
      });
    });
    document.querySelectorAll('[data-book-price]').forEach(function (el) { el.textContent = KAI_BOOK.price; });

    if (document.body.getAttribute('data-page') === 'book') return;
    var key = 'kaiBannerClosed';
    try { if (localStorage.getItem(key) === state) return; } catch (e) {}

    var bar = document.createElement('div');
    bar.className = 'book-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'New book');
    var msg = live
      ? 'My picture book <a href="' + bookPage + '"><b>Kai the AI Boy</b></a> is out now on Amazon. <a class="book-bar-cta" href="' + KAI_BOOK.amazonUrl + '" target="_blank" rel="noopener">Get a copy</a>'
      : 'New: I wrote a picture book that shows kids how AI learns. <a href="' + bookPage + '"><b>Kai the AI Boy</b></a> is coming soon on Amazon. <a class="book-bar-cta" href="' + bookPage + '">See the book</a>';
    bar.innerHTML = '<div class="wrap"><span class="book-bar-dot" aria-hidden="true"></span><p>' + msg +
      '</p><button type="button" class="book-bar-close" aria-label="Close this banner">&times;</button></div>';
    bar.querySelector('.book-bar-close').addEventListener('click', function () {
      bar.remove();
      try { localStorage.setItem(key, state); } catch (e) {}
    });
    document.body.insertBefore(bar, document.body.firstChild);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setUp);
  else setUp();
})();
