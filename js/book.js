/* Kai the AI Boy: book promotion on every page.
   amazonUrl is Book 1, the featured book: it drives the buy buttons and banner.
   series lists every book that is out. Add the next book's link here and its
   row on the book page turns into a "Buy on Amazon" link. */
var KAI_BOOK = {
  amazonUrl: 'https://www.amazon.com/dp/B0HV3SLSZM',
  price: '$15.70',
  series: {
    1: 'https://www.amazon.com/dp/B0HV3SLSZM',
    2: 'https://www.amazon.com/dp/B0HV5WWCRX',
    3: 'https://www.amazon.com/dp/B0HV61VT3Q',
    4: 'https://www.amazon.com/dp/B0HW1JRZKL',
    5: 'https://www.amazon.com/dp/B0HW2XXT16',
    6: 'https://www.amazon.com/dp/B0HX834QB3',
    7: 'https://www.amazon.com/dp/B0HX839P6B'
  }
};

(function () {
  var live = /^https:\/\//.test(KAI_BOOK.amazonUrl);
  var outCount = Object.keys(KAI_BOOK.series || {}).length;
  var state = live ? 'live' + outCount : 'soon';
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
        var data = { title: 'Kai the AI Boy and the House Price Line', text: 'A book that shows kids aged 5 to 8 how AI learns.', url: url };
        if (navigator.share) { navigator.share(data).catch(function () {}); return; }
        if (navigator.clipboard) {
          navigator.clipboard.writeText(url).then(function () {
            var old = b.textContent; b.textContent = 'Link copied'; setTimeout(function () { b.textContent = old; }, 1800);
          });
        }
      });
    });
    document.querySelectorAll('[data-book-n]').forEach(function (li) {
      var url = (KAI_BOOK.series || {})[li.getAttribute('data-book-n')];
      if (!url) return;
      var tag = li.querySelector('.tag');
      if (!tag || tag.tagName === 'A') return;
      var a = document.createElement('a');
      a.className = 'tag tag-buy';
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = 'Out now: buy on Amazon';
      // Click name for GoatCounter, e.g. book-buy-8
      a.setAttribute('data-goatcounter-click', 'book-buy-' + li.getAttribute('data-book-n'));
      tag.replaceWith(a);
      li.classList.add('is-out');
    });
    document.querySelectorAll('[data-book-price]').forEach(function (el) { el.textContent = KAI_BOOK.price; });

    addFormCheckBar();

    if (document.body.getAttribute('data-page') === 'book') return;
    var key = 'kaiBannerClosed';
    try { if (localStorage.getItem(key) === state) return; } catch (e) {}

    var bar = document.createElement('div');
    bar.className = 'book-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'New book');
    var msg = live
      ? (outCount > 1 ? 'My books <a data-goatcounter-click="banner-book" data-goatcounter-title="Banner: books" href="' + bookPage + '"><b>Kai the AI Boy</b></a>, Books 1 to ' + outCount + ', are out now on Amazon.' : 'My book <a data-goatcounter-click="banner-book" data-goatcounter-title="Banner: books" href="' + bookPage + '"><b>Kai the AI Boy</b></a> is out now on Amazon.') + ' <a class="book-bar-cta" data-goatcounter-click="banner-book-buy" data-goatcounter-title="Banner: buy on Amazon" href="' + KAI_BOOK.amazonUrl + '" target="_blank" rel="noopener">Get a copy</a>'
      : 'New: I wrote a book that shows kids how AI learns. <a data-goatcounter-click="banner-book" data-goatcounter-title="Banner: books" href="' + bookPage + '"><b>Kai the AI Boy</b></a> is coming soon on Amazon. <a class="book-bar-cta" data-goatcounter-click="banner-book" data-goatcounter-title="Banner: books" href="' + bookPage + '">See the book</a>';
    bar.innerHTML = '<div class="wrap"><span class="book-bar-dot" aria-hidden="true"></span><p>' + msg +
      '</p><button type="button" class="book-bar-close" aria-label="Close this banner">&times;</button></div>';
    bar.querySelector('.book-bar-close').addEventListener('click', function () {
      bar.remove();
      try { localStorage.setItem(key, state); } catch (e) {}
    });
    document.body.insertBefore(bar, document.body.firstChild);
  }

  /* Yellow Form Check bar. It goes in first, so the book bar (added after it,
     at the very top) sits above it. Closing it is remembered on its own. */
  function addFormCheckBar() {
    var fcKey = 'formCheckBarClosed';
    try { if (localStorage.getItem(fcKey) === '1') return; } catch (e) {}
    var fcUrl = base + 'form-check/';
    var fc = document.createElement('div');
    fc.className = 'fc-bar';
    fc.setAttribute('role', 'region');
    fc.setAttribute('aria-label', 'New project');
    fc.innerHTML = '<div class="wrap"><span class="fc-bar-tag">New</span><p>' +
      'Check your gym form with AI.<span class="fc-bar-more"> Upload a lift video and <a data-goatcounter-click="banner-form-check" data-goatcounter-title="Banner: Form Check" href="' + fcUrl + '"><b>Form Check</b></a> scores every rep, free in your browser.</span>' +
      ' <a class="fc-bar-cta" data-goatcounter-click="banner-form-check" data-goatcounter-title="Banner: Form Check" href="' + fcUrl + '">Try it</a></p>' +
      '<button type="button" class="fc-bar-close" aria-label="Close this banner">&times;</button></div>';
    fc.querySelector('.fc-bar-close').addEventListener('click', function () {
      fc.remove();
      try { localStorage.setItem(fcKey, '1'); } catch (e) {}
    });
    document.body.insertBefore(fc, document.body.firstChild);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setUp);
  else setUp();
})();
