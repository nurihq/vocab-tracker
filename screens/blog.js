import { Auth } from '../api.js?v=20261205_kanji_stroke_guides';
import { trackEvent } from '../analytics.js?v=20261205_kanji_stroke_guides';
import { navigate } from '../app.js?v=20261205_kanji_stroke_guides';

export function renderBlogScreen(container) {
  const isAuthed = Auth.isAuthenticated();

  container.innerHTML = `
    <div class="blog-container">
      <div class="blog-top-nav">
        <button class="btn btn-secondary btn-sm" id="blog-back-about-btn">← Back to About</button>
      </div>

      <article class="blog-article">
        <header class="blog-header">
          <div class="about-badge">
            <span>📖</span> <span>How monogenesis Works</span>
          </div>
          <h1 class="blog-title">A Visual Walkthrough of monogenesis</h1>
          <p class="blog-meta">December 5, 2026 · Product Guide</p>
          <p class="blog-lead">
            monogenesis is built to take you from your first words in a new language to reading and writing unfamiliar scripts with confidence. Here is how the workspace fits together—from choosing your languages down to inspecting individual characters on an interactive keyboard.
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
          <h2>3. Search, Listen, Reorder, and Study with Flashcards</h2>
          <p>
            Opening a deck gives you a focused list of your words alongside automatic romanised/phonetic breakdowns, instant text-to-speech playback, and a quick <strong>Move to deck</strong> selector so words flow naturally from <em>Practicing</em> to <em>Mastered</em>. Hit <strong>Study Deck</strong> at any time to launch flip-card review.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-fruit-deck.jpg" alt="Fruit deck word list in Khmer showing words, phonetic breakdowns, audio buttons, and Move to deck dropdowns" loading="lazy" />
            <figcaption>Inside the Fruit deck: phonetic breakdowns, audio playback, drag-and-drop sorting, and one-click deck moves.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>4. Zoom In on Every Character</h2>
          <p>
            For scripts like Khmer, tapping a word opens a zoomed breakdown modal. Every consonant, subscript (coeng), and dependent vowel is split into clickable tiles with color-coded series hints and individual audio, making complex clusters easy to read.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-word-modal.jpg" alt="Khmer word breakdown modal for fruit showing character-by-character tiles and speaker buttons" loading="lazy" />
            <figcaption>Tap any word to inspect its characters one by one, listen to each sound, or jump to that key on the keyboard.</figcaption>
          </figure>
        </section>

        <section class="blog-section">
          <h2>5. Locate Keys & Practice Writing Scripts</h2>
          <p>
            When you tap a character—or open a script guide directly—monogenesis highlights the exact keys on an interactive mobile-style keyboard (including Khmer, Japanese Hiragana/Katakana/Kanji, Russian, and Georgian). From there, you can jump straight into <strong>Practice</strong> mode for guided stroke-order drawing.
          </p>
          <figure class="blog-figure">
            <img src="/assets/blog/khmer-keyboard.png" alt="Interactive Khmer keyboard showing highlighted keys, romanisation hints, and Practice button" loading="lazy" />
            <figcaption>The interactive Khmer keyboard highlights characters from your word and links directly to stroke practice.</figcaption>
          </figure>
        </section>

        <footer class="blog-footer-cta">
          <p class="about-cta-text">
            Ready to build your own decks and explore writing systems?
          </p>
          <div class="about-cta-actions">
            <button class="btn btn-secondary btn-lg" id="blog-about-btn">
              <span>← About &amp; CEFR Guide</span>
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

  const backAbout = () => navigate('/about');
  container.querySelector('#blog-back-about-btn')?.addEventListener('click', backAbout);
  container.querySelector('#blog-about-btn')?.addEventListener('click', backAbout);
  container.querySelector('#blog-start-btn')?.addEventListener('click', () => {
    trackEvent('blog_cta_click', { isAuthed });
    navigate(isAuthed ? '#/languages' : '#/signin');
  });
}
