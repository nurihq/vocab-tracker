import { Auth } from '../api.js?v=20261221_kanji_reading_accordions';
import { trackEvent } from '../analytics.js?v=20261221_kanji_reading_accordions';
import { navigate } from '../app.js?v=20261221_kanji_reading_accordions';

export const BLOG_POSTS = [
  {
    slug: 'how-it-works',
    title: 'A Visual Walkthrough of monogenesis',
    date: 'December 5, 2026',
    tag: 'Product Guide',
    summary: 'How the workspace fits together—from multi-language tracking, custom decks, and flashcards down to character-by-character breakdowns, interactive keyboards, and stroke-order practice.'
  }
];

function renderBlogIndex(container) {
  container.innerHTML = `
    <div class="blog-container">
      <header class="blog-index-header">
        <div class="about-badge">
          <span>📖</span> <span>monogenesis Blog</span>
        </div>
        <h1 class="blog-title">Stories &amp; Guides</h1>
        <p class="blog-lead">Notes on how monogenesis works and tools for learning languages and scripts.</p>
      </header>

      <div class="blog-index-list">
        ${BLOG_POSTS.map(post => `
          <a href="/blog/${post.slug}" class="blog-index-card" data-slug="${post.slug}">
            <div class="blog-index-card-meta">
              <span class="badge">${post.tag}</span>
              <span>${post.date}</span>
            </div>
            <h2 class="blog-index-card-title">${post.title}</h2>
            <p class="blog-index-card-summary">${post.summary}</p>
            <span class="blog-index-card-cta">Read post →</span>
          </a>
        `).join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('.blog-index-card').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const slug = link.getAttribute('data-slug');
      trackEvent('blog_post_open', { slug });
      navigate(`/blog/${slug}`);
    });
  });
}

function renderHowItWorksPost(container) {
  const isAuthed = Auth.isAuthenticated();

  container.innerHTML = `
    <div class="blog-container">
      <article class="blog-article">
        <header class="blog-header">
          <div class="about-badge">
            <span>📖</span> <span>Product Guide</span>
          </div>
          <h1 class="blog-title">A Visual Walkthrough of monogenesis</h1>
          <p class="blog-meta">December 5, 2026 · Product Guide</p>
          <p class="blog-lead">
            monogenesis is built to take you from your first words in a new language to reading and writing unfamiliar scripts with confidence. Here is how the workspace fits together—from choosing your languages and studying flashcards down to inspecting individual characters and practicing stroke order.
          </p>
        </header>

        <section class="blog-section">
          <h2>1. Track Multiple Languages in One Place</h2>
          <p>
            Start from the <strong>Study Languages</strong> hub. Each language card shows your live word count and lets you jump straight into your decks, reorder languages by dragging, or add a new language whenever you are ready.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/study-languages.jpg" alt="Study Languages screen showing Khmer, English, Dutch, Spanish, Japanese, Xhosa, French, Indonesian, Georgian, German, and Russian" loading="lazy" />
            <figcaption>Your Study Languages dashboard keeps every language—and its vocabulary count—one tap away.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>2. Organize Words into Custom Decks</h2>
          <p>
            Inside any language, vocabulary is grouped into themed <strong>Decks</strong> such as <em>Idioms</em>, <em>Fruit</em>, <em>Food</em>, <em>Practicing</em>, and <em>Mastered</em>. You can create custom decks, drag them into your preferred order, hide decks you are not focusing on, or open the <em>All</em> deck to browse everything together.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-decks.jpg" alt="Khmer Decks grid showing Idioms, Fruit, Food, Adjectives, Numbers, Practicing, Mastered, and All decks" loading="lazy" />
            <figcaption>Decks let you separate everyday themes from active practice and mastered words.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>3. Easy to Add a Word with Auto-Translate</h2>
          <p>
            Adding new vocabulary takes seconds. Type a word in your base language and <strong>Auto-Translate</strong> fetches translation options, plays pronunciation audio, and fills in phonetic notes automatically—or switch to <strong>Manual Entry</strong> anytime.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/add-word-modal.jpg" alt="Add Word modal showing Auto-Translate mode translating cheerful into Khmer with phonetic notes and audio button" loading="lazy" />
            <figcaption>Auto-Translate fills in translation candidates, pronunciation audio, and phonetic notes automatically.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>4. Search, Listen, Reorder, and Move Words</h2>
          <p>
            Opening a deck gives you a focused list of your words alongside automatic romanised/phonetic breakdowns, instant text-to-speech playback, and a quick <strong>Move to deck</strong> dropdown so words flow naturally from <em>Practicing</em> to <em>Mastered</em>. Hit <strong>Study Deck</strong> at any time to launch flip-card review.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-fruit-deck.jpg" alt="Fruit deck word list in Khmer showing words, phonetic breakdowns, audio buttons, and Move to deck dropdowns" loading="lazy" />
            <figcaption>Inside the Fruit deck: phonetic breakdowns, audio playback, drag-and-drop sorting, and one-click deck moves.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>5. Study Decks with Flippy Flashcards &amp; Hints</h2>
          <p>
            Flashcard mode lets you study front-to-back or flip languages at the top, shuffle cards, and toggle inline romanisation hints and character breakdowns right on the card. You can also move a word to another deck without leaving your study session.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-flashcards.png" alt="Flashcard view for Khmer word fruit with romanisation hints, character breakdown tiles, audio button, and flip controls" loading="lazy" />
            <figcaption>Flashcards include toggleable phonetic hints, character-by-character breakdowns, audio, and keyboard shortcuts.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>6. Zoom In on Every Character</h2>
          <p>
            For scripts like Khmer, tapping a word opens a zoomed breakdown modal. Every consonant, subscript (coeng), and dependent vowel is split into clickable tiles with color-coded series hints and individual audio, making complex clusters easy to read.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-word-modal.jpg" alt="Khmer word breakdown modal for fruit showing character-by-character tiles and speaker buttons" loading="lazy" />
            <figcaption>Tap any word to inspect its characters one by one, listen to each sound, or jump to that key on the keyboard.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>7. Locate Keys on Interactive Script Keyboards</h2>
          <p>
            When you tap a character—or open a script guide directly—monogenesis highlights the exact keys on an interactive mobile-style keyboard (including Khmer, Japanese Hiragana/Katakana/Kanji, Thai, Vietnamese, Korean, Russian, Georgian, and Arabic).
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-keyboard.png" alt="Interactive Khmer keyboard showing highlighted keys, romanisation hints, and Practice button" loading="lazy" />
            <figcaption>The interactive Khmer keyboard highlights characters from your word and links directly to stroke practice.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>8. Practice Writing with Guided Stroke Order</h2>
          <p>
            Hit <strong>Practice</strong> to draw each character stroke by stroke. Numbered circles and directional arrows show where each stroke begins and which way to draw, while section progress bars track what you have learned across the entire script.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-stroke-practice.jpg?v=20261221_kanji_reading_accordions" alt="Khmer stroke order practice screen showing completed strokes in green, active stroke 3 guide, and section progress bars" loading="lazy" />
            <figcaption>Interactive stroke-order practice with numbered guides, directional arrows, and live progress tracking.</figcaption>
          </figure>
        </section>

        <footer class="blog-footer-cta">
          <p class="about-cta-text">
            Ready to build your own decks and explore writing systems?
          </p>
          <div class="about-cta-actions">
            <button class="btn btn-secondary btn-lg" id="blog-about-btn">
              <span>← All Blog Posts</span>
            </button>
            <button class="btn btn-primary btn-lg" id="blog-start-btn">
              <span>${isAuthed ? 'Open Study Languages' : 'Start Learning'}</span>
              <span>→</span>
            </button>
          </div>
        </footer>
      </article>
    </div>
  `;

  const backToIndex = () => navigate('/blog');
  container.querySelector('#blog-about-btn')?.addEventListener('click', backToIndex);
  container.querySelector('#blog-start-btn')?.addEventListener('click', () => {
    trackEvent('blog_cta_click', { isAuthed });
    navigate(isAuthed ? '#/languages' : '#/signin');
  });
}

export function renderBlogScreen(container, slug = null) {
  if (!slug) {
    return renderBlogIndex(container);
  }
  if (slug === 'how-it-works') {
    return renderHowItWorksPost(container);
  }
  return renderBlogIndex(container);
}
