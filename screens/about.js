import { t, autoTranslateUi } from '../i18n.js?v=20261206_fix_contact_form_origin';
import { Auth } from '../api.js?v=20261206_fix_contact_form_origin';
import { trackEvent } from '../analytics.js?v=20261206_fix_contact_form_origin';
import { navigate } from '../app.js?v=20261206_fix_contact_form_origin';

const CONTACT_ENDPOINT = 'https://5osdsd7re7htcmddembdmucjv40ikqlo.lambda-url.us-east-1.on.aws/';
const CONTACT_DOMAIN = 'monogenesis.org';

export function renderAboutScreen(container) {
  const isAuthed = Auth.isAuthenticated();

  const CEFR_TIERS = [
    {
      cefr: 'A1',
      tier: 'A1',
      totalWords: '500',
      wordsNeeded: '+250',
      reason: 'Basic greetings, simple requests, and core everyday words to get started.',
      badgeClass: 'badge-a1'
    },
    {
      cefr: 'A1',
      tier: 'A1+',
      totalWords: '750',
      wordsNeeded: '+250',
      reason: 'Simple descriptions, asking common questions, and connecting basic ideas.',
      badgeClass: 'badge-a1'
    },
    {
      cefr: 'A2',
      tier: 'A2',
      totalWords: '1,000',
      wordsNeeded: '+500',
      reason: 'Everyday conversations about family, shopping, dining out, and work.',
      badgeClass: 'badge-a2'
    },
    {
      cefr: 'A2',
      tier: 'A2+',
      totalWords: '1,500',
      wordsNeeded: '+500',
      reason: 'Talking about past trips, personal plans, and daily experiences.',
      badgeClass: 'badge-a2'
    },
    {
      cefr: 'B1',
      tier: 'B1',
      totalWords: '2,000',
      wordsNeeded: '+1,000',
      reason: 'Sharing personal opinions, discussing goals, and handling everyday travel on your own.',
      badgeClass: 'badge-b1'
    },
    {
      cefr: 'B1',
      tier: 'B1+',
      totalWords: '3,000',
      wordsNeeded: '+1,000',
      reason: 'Explaining complex points, following podcasts or videos, and chatting more naturally.',
      badgeClass: 'badge-b1'
    },
    {
      cefr: 'B2',
      tier: 'B2',
      totalWords: '4,000',
      wordsNeeded: '+2,000',
      reason: 'Fluent workplace conversations, spontaneous banter, and common idioms.',
      badgeClass: 'badge-b2'
    },
    {
      cefr: 'B2',
      tier: 'B2+',
      totalWords: '6,000',
      wordsNeeded: '+2,000',
      reason: 'Handling technical discussions, cultural humor, and active debates comfortably.',
      badgeClass: 'badge-b2'
    },
    {
      cefr: 'C1',
      tier: 'C1',
      totalWords: '8,000',
      wordsNeeded: '+8,000',
      reason: 'Academic reading, nuanced writing, jokes, and expressing subtle shades of meaning.',
      badgeClass: 'badge-c1'
    },
    {
      cefr: 'C2',
      tier: 'C2',
      totalWords: '16,000+',
      wordsNeeded: '—',
      reason: 'Complete near-native fluency across virtually any topic or context.',
      badgeClass: 'badge-c2'
    }
  ];

  container.innerHTML = `
    <div class="about-container">
      <div class="about-header">
        <div class="about-badge">
          <span>📚</span> <span>Vocabulary Framework</span>
        </div>
        <h1 class="about-title">Vocabulary Growth is Exponential</h1>
        <p class="about-subtitle">
          Language acquisition doesn't advance in straight lines. As you progress from the basics to professional fluency, each tier demands an expanding foundation of vocabulary families.
        </p>
      </div>

      <div class="about-table-card">
        <div class="table-responsive">
          <table class="cefr-table">
            <thead>
              <tr>
                <th>CEFR Level</th>
                <th>Extended Tier</th>
                <th>Total Word Families</th>
                <th>Words to Next Tier</th>
                <th>What You Can Express</th>
              </tr>
            </thead>
            <tbody>
              ${CEFR_TIERS.map(row => `
                <tr>
                  <td>
                    <span class="cefr-badge ${row.badgeClass}">${row.cefr}</span>
                  </td>
                  <td class="tier-cell"><strong>${row.tier}</strong></td>
                  <td class="num-cell"><strong>${row.totalWords}</strong></td>
                  <td class="advance-cell"><span class="advance-badge">${row.wordsNeeded}</span></td>
                  <td class="reason-cell">${row.reason}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="about-footer-cta">
        <p class="about-cta-text">
          Track your personal word collections, create custom decks, and master vocabulary at your own pace.
        </p>
        <button class="btn btn-primary btn-lg" id="about-start-btn">
          <span>${isAuthed ? t('studyLanguages') : t('startLearning')}</span>
          <span>→</span>
        </button>
      </div>

      <!-- Contact modal (shared Lambda-backed form-mailer) -->
      <div class="about-modal-backdrop" id="about-contact-backdrop" hidden>
        <div class="about-modal" role="dialog" aria-modal="true" aria-labelledby="about-contact-title">
          <div class="about-modal-header">
            <h2 id="about-contact-title">Contact Us</h2>
            <button type="button" class="about-modal-close" id="about-contact-close" aria-label="Close">✕</button>
          </div>
          <form class="about-form" id="contactForm" action="${CONTACT_ENDPOINT}" method="POST">
            <label class="about-field">
              <span>Your name</span>
              <input type="text" name="name" placeholder="Jane Smith" required />
            </label>
            <label class="about-field">
              <span>Email address</span>
              <input type="email" name="email" placeholder="jane@example.com" required />
            </label>
            <label class="about-field">
              <span>Topic</span>
              <select name="subject">
                <option value="general" selected>General question</option>
                <option value="feedback">Feedback or idea</option>
                <option value="bug">Something is not working</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label class="about-field">
              <span>Message</span>
              <textarea name="message" rows="5" placeholder="Your message" required></textarea>
            </label>

            <!-- HONEYPOT (anti-spam) -->
            <div style="display:none;" aria-hidden="true">
              <label for="website_url">Leave this field blank</label>
              <input type="text" name="website_url" id="website_url" tabindex="-1" autocomplete="off" />
            </div>

            <input type="hidden" name="domain" value="${CONTACT_DOMAIN}" />
            <input type="hidden" name="_redirect" value="https://${CONTACT_DOMAIN}/?contact=success#/about" />
            <input type="hidden" name="_subject" value="New message from monogenesis" />

            <p id="about-contact-error" style="display: none; color: var(--accent-red, #ef4444); font-size: 0.85rem; margin: 0 0 0.5rem;"></p>

            <button type="submit" class="btn btn-primary about-submit" id="submitBtn">Send message</button>
          </form>
        </div>
      </div>

      <!-- Contact Success modal -->
      <div class="about-modal-backdrop" id="about-success-backdrop" hidden>
        <div class="about-modal about-modal-small" role="dialog" aria-modal="true" aria-labelledby="about-success-title">
          <h2 id="about-success-title">Thank you</h2>
          <p>Your message is on its way. Thank you for reaching out.</p>
          <button type="button" class="btn btn-primary" id="about-success-close">Close</button>
        </div>
      </div>
    </div>
  `;

  autoTranslateUi(container);

  const contactBackdrop = container.querySelector('#about-contact-backdrop');
  const successBackdrop = container.querySelector('#about-success-backdrop');
  const contactForm = container.querySelector('#contactForm');

  const openContact = () => {
    if (!contactBackdrop) return;
    contactBackdrop.hidden = false;
    trackEvent('about_contact_open');
    const first = contactForm?.querySelector('input[name="name"]');
    if (first) first.focus();
  };
  const closeContact = () => { if (contactBackdrop) contactBackdrop.hidden = true; };
  const closeSuccess = () => { if (successBackdrop) successBackdrop.hidden = true; };

  container.querySelector('#about-contact-close')?.addEventListener('click', closeContact);
  contactBackdrop?.addEventListener('click', (e) => { if (e.target === contactBackdrop) closeContact(); });
  container.querySelector('#about-success-close')?.addEventListener('click', closeSuccess);
  successBackdrop?.addEventListener('click', (e) => { if (e.target === successBackdrop) closeSuccess(); });

  const onOpenContactEvent = () => {
    if (!document.body.contains(contactBackdrop)) {
      window.removeEventListener('monogenesis-open-contact', onOpenContactEvent);
      return;
    }
    openContact();
  };
  window.addEventListener('monogenesis-open-contact', onOpenContactEvent);

  const emailInput = contactForm?.querySelector('input[name="email"]');
  const errorEl = container.querySelector('#about-contact-error');
  emailInput?.addEventListener('input', () => {
    emailInput.setCustomValidity('');
  });

  contactForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (errorEl) {
      errorEl.style.display = 'none';
      errorEl.textContent = '';
    }

    const formData = new FormData(contactForm);
    const name = String(formData.get('name') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const subject = String(formData.get('subject') || 'general').trim();
    const message = String(formData.get('message') || '').trim();
    const websiteUrl = String(formData.get('website_url') || '');

    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      emailInput.setCustomValidity('Please enter a valid email address (e.g. jane@example.com).');
      emailInput.reportValidity();
      return;
    }

    const btn = container.querySelector('#submitBtn');
    if (btn) {
      btn.textContent = 'Sending…';
      btn.disabled = true;
    }
    trackEvent('about_contact_submit');

    try {
      // Submit via CORS fetch with referrerPolicy: 'origin' so browsers send the real
      // Origin and Referer headers despite <meta name="referrer" content="no-referrer">
      // (which is needed for Google TTS).
      const res = await fetch(CONTACT_ENDPOINT, {
        method: 'POST',
        mode: 'cors',
        referrerPolicy: 'origin',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          name,
          email,
          subject,
          message,
          website_url: websiteUrl,
          domain: CONTACT_DOMAIN,
          _subject: 'New message from monogenesis'
        })
      });

      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      contactForm.reset();
      closeContact();
      if (successBackdrop) successBackdrop.hidden = false;
    } catch (err) {
      console.error('Contact form submission failed:', err);
      if (errorEl) {
        errorEl.textContent = 'Sorry, could not send your message. Please try again.';
        errorEl.style.display = 'block';
      }
    } finally {
      if (btn) {
        btn.textContent = 'Send message';
        btn.disabled = false;
      }
    }
  });

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('contact') === 'success' || window.location.hash.includes('#success')) {
    if (successBackdrop) successBackdrop.hidden = false;
    window.history.replaceState(null, '', '/#/about');
  }

  const startBtn = container.querySelector('#about-start-btn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      trackEvent('about_cta_click', { isAuthed });
      if (isAuthed) {
        navigate('#/languages');
      } else {
        navigate('#/signin');
      }
    });
  }
}
