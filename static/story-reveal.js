'use strict';

window.BrackenreachStoryReveal = (() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let active = null;

  function atLatestTurn(transcript) {
    return transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 16;
  }

  function finish(fadeRoll = false) {
    if (!active) return;
    const { frame, narration, text, skip, roll, footer, transcript } = active;
    active = null;
    cancelAnimationFrame(frame);
    const follow = atLatestTurn(transcript);
    const hadFocus = document.activeElement === skip;
    narration.textContent = text;
    skip.remove();
    if (roll) {
      roll.hidden = false;
      roll.classList.toggle('story-roll-arrival', fadeRoll);
    }
    if (footer) footer.hidden = false;
    if (follow) transcript.scrollTop = transcript.scrollHeight;
    if (hadFocus) {
      narration.tabIndex = -1;
      narration.focus({ preventScroll: true });
    }
  }

  function start(turn, transcript) {
    finish();
    const narration = turn.querySelector('.narration');
    if (reducedMotion.matches || !narration?.textContent) return;

    const text = narration.textContent;
    const words = text.match(/\s+|\S+\s*/gu);
    const duration = Math.min(3400, Math.max(650, words.length * 47));
    const roll = turn.querySelector('.roll');
    const footer = turn.querySelector('.turn-meta');
    if (roll) roll.hidden = true;
    if (footer) footer.hidden = true;

    // Screen readers get one complete paragraph, while only the visual copy changes.
    const transcriptText = document.createElement('span');
    transcriptText.className = 'visually-hidden';
    transcriptText.textContent = text;
    const visual = document.createElement('span');
    visual.className = 'story-typing';
    visual.setAttribute('aria-hidden', 'true');
    narration.replaceChildren(transcriptText, visual);

    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'button button-quiet story-skip';
    skip.textContent = 'Show text now';
    skip.addEventListener('click', () => finish());
    narration.after(skip);

    const started = performance.now();
    let shown = 0;
    active = { narration, text, skip, roll, footer, transcript, frame: 0 };

    function reveal(now) {
      if (reducedMotion.matches) {
        finish();
        return;
      }
      const elapsed = now - started;
      const next = Math.min(words.length, 1 + Math.floor((elapsed / duration) * words.length));
      if (next > shown) {
        const follow = atLatestTurn(transcript);
        const phrase = document.createElement('span');
        phrase.className = 'story-phrase';
        phrase.textContent = words.slice(shown, next).join('');
        visual.append(phrase);
        if (follow) transcript.scrollTop = transcript.scrollHeight;
        shown = next;
      }
      if (elapsed >= duration + 150) finish(true);
      else active.frame = requestAnimationFrame(reveal);
    }

    reveal(started);
  }

  return { start, finish };
})();
