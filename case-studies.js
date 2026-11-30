/* ============================================================
   Case Studies — curated examples with embedded model videos.
   Data: case-data.js and coverage-data.js. Per case: input material
   on top (keyframe / clip / prompt, annotated for IF), output
   videos three per row, objective metrics under each applicable output. Lightbox with
   prev/next and keyboard navigation.
   ============================================================ */
(() => {
  'use strict';
  // a reload always starts at the top of the page (no hash deep-link)
  if (window.history && 'scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  if (!window.location.hash) window.scrollTo(0, 0);
  let activeModule = 'cs';
  let viewerModule = null;
  let together = null;

  function playbackControls(panel, evidenceWindow) {
    const videos = [...panel.querySelectorAll('video')];
    const toolbar = panel.querySelector('.cs-playback');
    if (!toolbar || videos.length < 2) return null;
    const button = toolbar.querySelector('.cs-play-all');
    const evidenceButton = toolbar.querySelector('.cs-play-evidence');
    const evidenceLabel = evidenceButton?.textContent;
    const status = toolbar.querySelector('[role="status"]');
    const tracks = toolbar.querySelector('.cs-audio-tracks');
    const defaultAudio = videos.findIndex(video => video.dataset.audioLabel && video.dataset.audioLabel !== 'Source');
    let audioIndex = Math.max(0, defaultAudio);
    const trackButtons = videos.map((video, index) => {
      const track = document.createElement('button');
      track.type = 'button';
      track.textContent = video.dataset.audioLabel || 'Source';
      track.setAttribute('aria-pressed', String(index === audioIndex));
      track.addEventListener('click', () => selectAudio(index));
      tracks.appendChild(track);
      return track;
    });
    let generation = 0, timer = null, buffering = false;
    const expectedPauses = new WeakSet();
    const controller = {videos, stop};
    function sound() {
      videos.forEach((video, index) => {
        const muted = index !== audioIndex;
        if (video.muted !== muted) video.muted = muted;
      });
    }
    function selectAudio(index) {
      audioIndex = index;
      trackButtons.forEach((track, i) => track.setAttribute('aria-pressed', String(i === audioIndex)));
      if (together === controller) sound();
    }
    function pauseVideos() {
      videos.forEach(v => { if (!v.paused) { expectedPauses.add(v); v.pause(); } });
    }
    function stop(message = '') {
      generation++;
      if (together === controller) together = null;
      clearInterval(timer); timer = null; buffering = false;
      pauseVideos(); videos.forEach(v => { v.muted = false; });
      button.textContent = 'Play all'; button.setAttribute('aria-pressed', 'false');
      if (evidenceButton) {
        evidenceButton.textContent = evidenceLabel;
        evidenceButton.setAttribute('aria-pressed', 'false');
      }
      toolbar.dataset.playback = 'stopped'; status.textContent = message;
    }
    function ready(video) {
      if (video.readyState >= 3) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => finish(new Error('loading')), 25000);
        const loaded = () => finish();
        const failed = () => finish(new Error('media'));
        function finish(error) {
          clearTimeout(timeout); video.removeEventListener('canplay', loaded); video.removeEventListener('error', failed);
          error ? reject(error) : resolve();
        }
        video.addEventListener('canplay', loaded); video.addEventListener('error', failed);
        video.preload = 'auto';
        if (video.networkState === HTMLMediaElement.NETWORK_EMPTY) video.load();
      });
    }
    async function playAll(window = null) {
      if (together === controller) { stop(); return; }
      together?.stop();
      document.querySelectorAll('video').forEach(v => { if (!videos.includes(v)) v.pause(); });
      pauseVideos();
      const token = ++generation;
      together = controller; toolbar.dataset.playback = 'loading';
      const activeButton = window ? evidenceButton : button;
      activeButton.textContent = 'Cancel'; activeButton.setAttribute('aria-pressed', 'true'); status.textContent = 'Loading videos…';
      sound();
      try {
        await Promise.all(videos.map(ready));
        if (token !== generation || together !== controller) return;
        const start = window?.[0] ?? 0;
        videos.forEach(v => { v.currentTime = start; v.playbackRate = 1; });
        toolbar.dataset.playback = 'playing'; activeButton.textContent = 'Pause all'; status.textContent = '';
        await Promise.all(videos.map(v => v.play()));
        if (token !== generation || together !== controller) return;
        timer = setInterval(() => {
          if (together !== controller) return;
          if (videos.every(v => v.ended)) { stop(); return; }
          const unfinished = videos.filter(v => !v.ended);
          if (unfinished.some(v => v.readyState < 3)) {
            buffering = true; pauseVideos(); status.textContent = 'Buffering…'; return;
          }
          if (buffering) {
            buffering = false; status.textContent = '';
            unfinished.forEach(v => v.play().catch(() => { if (together === controller) stop('Press Play all to try again.'); }));
          }
          const reference = unfinished.reduce((a, b) => a.duration >= b.duration ? a : b);
          if (window && reference.currentTime >= window[1]) { stop(); return; }
          unfinished.forEach(v => {
            if (v !== reference && !v.seeking && Math.abs(v.currentTime - reference.currentTime) > .25)
              v.currentTime = Math.min(reference.currentTime, Math.max(0, v.duration - .02));
          });
        }, 200);
      } catch (_) {
        if (token === generation) stop('Videos could not start together. Please try again.');
      }
    }
    button.addEventListener('click', () => playAll());
    evidenceButton?.addEventListener('click', () => playAll(evidenceWindow));
    videos.forEach((video, index) => video.addEventListener('volumechange', () => {
      if (together === controller && !video.muted && index !== audioIndex) {
        selectAudio(index);
      }
    }));
    videos.forEach(v => v.addEventListener('pause', () => {
      if (expectedPauses.has(v)) { expectedPauses.delete(v); return; }
      if (together === controller && toolbar.dataset.playback === 'playing' && !v.ended) stop();
    }));
    return controller;
  }

  function mount(C, prefix, coverage = false) {
  if (!C) return;
  const $ = id => document.getElementById(id.replace(/^cs-/, `${prefix}-`));
  const module = document.getElementById(coverage ? 'animation-coverage' : 'evaluation-dimensions');
  module.addEventListener('pointerdown', () => { activeModule = prefix; });
  module.addEventListener('focusin', () => { activeModule = prefix; });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const TASK_LABEL = {joint:'Joint audio-video',video_only:'Video only',speech:'Speech',audio_only:'Non-speech audio'};
  const RANK_LABEL = coverage
    ? {high: 'Good', mid: 'Fair', low: 'Poor'}
    : {high: 'High', mid: 'Mid', low: 'Low'};
  // leaderboard dual-level tier per family: automatic metrics vs judged dimensions
  const TIER_OF = {vq: 'OBJ', ta: 'OBJ', if: 'OBJ', fp: 'SUB', aq: 'OBJ', av: 'OBJ', instr: 'SUB', hl: 'SUB', experiments: 'SUB'};
  const flat = C.families.flatMap(f => [...f.cases, ...(f.related || [])]);
  let caseIdx = 0, zoom = -1;
  let playback = null;
  let viewerTrigger = null;
  const lastCase = new Map();
  const completeTasks = coverage
    ? C.families.flatMap(family => family.aspects).find(aspect => aspect.label === 'Complete Tasks')
    : null;

  function coveragePath(key) {
    const family = C.families.find(f => f.key === C.cases[key].category_id);
    const aspect = family.aspects.find(a => a.cases.includes(key));
    if (aspect === completeTasks) return {aspect};
    return {family, aspect};
  }
  function selectCase(key, focusKey) {
    const index = flat.indexOf(key);
    if (index < 0) return;
    caseIdx = index;
    if (coverage) {
      for (const group of Object.values(coveragePath(key))) {
        if (group) lastCase.set(group, key);
      }
    }
    render();
    if (focusKey) $('cs-chips').querySelector(`[data-nav-key="${focusKey}"]`)?.focus({preventScroll: true});
  }

  function exampleButton(key, number) {
    const c = C.cases[key];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'cs-chip' + (key === flat[caseIdx] ? ' active' : '');
    chip.setAttribute('aria-pressed', String(key === flat[caseIdx]));
    chip.dataset.navKey = key;
    const label = number == null ? c.label : `Example ${number}`;
    chip.title = `${label}: ${c.title}`;
    chip.setAttribute('aria-label', number == null ? label : chip.title);
    chip.textContent = number ?? c.chip_label;
    chip.addEventListener('click', () => selectCase(key, key));
    return chip;
  }

  function coverageNavigation(box) {
    const selected = flat[caseIdx];
    const {family, aspect} = coveragePath(selected);

    function groupButton(group, active, level) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = level === 'category' ? 'cs-category' : 'cov-filter';
      button.classList.toggle('active', group === active);
      button.dataset.navKey = group === completeTasks ? 'complete-tasks' : level + '-' + (group.key || group.label);
      button.setAttribute('aria-pressed', String(group === active));
      button.textContent = group.label;
      button.addEventListener('click', () => {
        if (group === active) return;
        const members = group.aspects ? group.aspects.find(entry => entry !== completeTasks).cases : group.cases;
        selectCase(lastCase.get(group) || members[0], button.dataset.navKey);
      });
      return button;
    }

    function groupRow(label, groups, active, level) {
      const row = document.createElement('div');
      row.className = level === 'category' ? 'cs-categories' : 'cov-filter-row';
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', label);
      if (level === 'aspect') {
        const caption = document.createElement('span');
        caption.className = 'cov-filter-label';
        caption.textContent = label;
        row.appendChild(caption);
      }
      groups.forEach(group => row.appendChild(groupButton(group, active, level)));
      return row;
    }

    const top = document.createElement('div');
    top.className = 'cov-top-nav';
    top.classList.toggle('cov-top-nav-complete', aspect === completeTasks);
    const modalities = C.families.filter(group => group.aspects.some(entry => entry !== completeTasks));
    top.appendChild(groupRow('Editing modalities', modalities, family, 'category'));
    if (completeTasks) {
      const button = groupButton(completeTasks, aspect, 'category');
      button.classList.add('cov-complete-tab');
      top.appendChild(button);
    }
    box.appendChild(top);
    if (family) box.appendChild(groupRow('Aspect', family.aspects.filter(entry => entry !== completeTasks), aspect, 'aspect'));
    const row = document.createElement('div');
    row.className = 'cov-filter-row cov-example-picker';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Example');
    const caption = document.createElement('span');
    caption.className = 'cov-filter-label';
    caption.textContent = 'Example';
    row.appendChild(caption);
    aspect.cases.forEach((key, i) => row.appendChild(exampleButton(key, i + 1)));
    box.appendChild(row);
  }

  const metricName = id => {
    const m = (window.AVCODEEDIT_DATA?.metrics || []).find(x => x.id === id);
    return m ? m.name : id;
  };
  function fmtScore(id, value, precision = 3) {
    const number = Number(value);
    if (['IF','FP','FP retention'].includes(id)) return `${number.toFixed(1)}%`;
    if (['VP','SI','DQ','AQ','AVT'].includes(id)) return `${number} / 5`;
    if (id === 'Overall') return `${number.toFixed(2)} / 5`;
    return number.toFixed(precision);
  }

  function chipRow() {
    const box = $('cs-chips');
    box.innerHTML = '';
    if (coverage) return coverageNavigation(box);
    for (const fam of C.families) {
      const row = document.createElement('div');
      row.className = 'cs-chip-row';
      const label = document.createElement('span');
      label.className = 'cs-family-label';
      const tier = TIER_OF[fam.key] || 'OBJ';
      label.innerHTML = `<i class="cs-tier ${tier === 'SUB' ? 'sub' : 'obj'}" title="${tier === 'SUB' ? 'Subjective — judged dimensions' : 'Objective — automatic metrics'}">${tier}</i>${esc(fam.label)}`;
      row.appendChild(label);
      for (const key of fam.cases) {
        row.appendChild(exampleButton(key));
      }
      box.appendChild(row);
    }
  }

  function scoreChips(model, c) {
    return c.metrics.flatMap(k => {
      const value=model.scores?.[k];
      if (value == null && model.id === 'source') return [];
      return `<span class="sc"><b>${esc(k)}</b> ${value != null ? fmtScore(k, value, c.precision) : '—'}</span>`;
    }).join('');
  }

  function annotatedPrompt(inp, models) {
      let offset = 0;
      const body = inp.spans.map(s => {
        offset += s.t.length;
        if (!s.m.length) return `<span class="cs-instruction-text">${esc(s.t)}</span>`;
        const mks = s.m.map(id => inp.marks.find(x => x.id === id));
        const modelLabel = mk => {
          const model = models.find(m => mk.model_id ? m.id===mk.model_id : m.rank === mk.rank);
          return model ? model.name : RANK_LABEL[mk.rank];
        };
        const notes = mks.map(mk => `${modelLabel(mk)}: ${mk.short}`).join('\n');
        const miss = mks.some(m => m.rank === 'low'),
              part = mks.some(m => m.rank === 'mid');
        const cls = miss && part ? 'mk-both' : miss ? 'mk-missing' : 'mk-partial';
        // Colors identify the selected output tier: red Low, yellow Mid.
        const tags = mks.filter(mk => mk.end === offset).map(mk => `<i class="mk-note ${mk.rank}">[${esc(modelLabel(mk))}: ${esc(mk.short || '')}]</i>`).join(' ');
        return `<mark class="${cls}" title="${esc(notes)}"><span class="cs-instruction-text">${esc(s.t)}</span></mark>${tags ? ' ' + tags : ''}`;
      }).join('');
      return `<details class="cs-prompt" open><summary>Editing instruction</summary>
        <p class="cs-prompt-body">${body}</p>
        <div class="cs-legend-block">
          <span class="leg low"><i class="sw"></i>red — ${esc(inp.legend?.red || "missing from the Low model's video")}</span>
          <span class="leg mid"><i class="sw"></i>yellow — ${esc(inp.legend?.yellow || "incomplete in the Mid model's video")}</span>
        </div></details>`;

  }

  function coveragePrompt(inp) {
    const text = inp.prompt;
    const focus = inp.focus_spans || [];
    const highlighted = (start, end) => {
      let cursor = start;
      let html = '';
      for (const span of focus) {
        const a = Math.max(start, span.start), b = Math.min(end, span.end);
        if (a >= b) continue;
        html += esc(text.slice(cursor, a)) + `<mark class="cov-instruction-focus">${esc(text.slice(a, b))}</mark>`;
        cursor = b;
      }
      return html + esc(text.slice(cursor, end));
    };
    const markers = [...text.matchAll(/(?:^|\s)(\d+)\.\s+/g)];
    const numbered = markers.length > 1 && markers[0].index === 0 &&
      markers.every((marker, index) => Number(marker[1]) === index + 1);
    const body = numbered ? `<ol class="cs-prompt-body cov-instruction-list" role="list">${markers.map((marker, index) => {
      const start = marker.index + marker[0].length;
      const end = text.slice(0, markers[index + 1]?.index ?? text.length).trimEnd().length;
      return `<li><span class="cov-instruction-text">${highlighted(start, end)}</span></li>`;
    }).join('')}</ol>` : `<p class="cs-prompt-body">${highlighted(0, text.length)}</p>`;
    return `<details class="cs-prompt cov-instruction"${focus.length ? ' open' : ''}>
      <summary>Editing instruction<span class="cov-instruction-toggle" aria-hidden="true"></span></summary>
      ${body}</details>`;
  }

  function inputBlock(c) {
    if (!coverage && !['instr','fp'].includes(c.family_key) && !c.input?.show) return '';
    const inp = c.input;
    if (!inp) return '';  // groups without input material render nothing
    let media = '';
    if (inp.media && inp.type === 'keyframe') {
      media = `<figure class="cs-input-media"><img src="${esc(inp.media)}" alt="Reference keyframe for ${esc(c.title)}"><figcaption>Reference keyframe</figcaption></figure>`;
    } else if (inp.media) {
      media = `<figure class="cs-input-media"><video src="${esc(inp.media)}" controls playsinline preload="none" poster="${esc(inp.vposter || '')}"></video><figcaption>Source</figcaption></figure>`;
    }
    let prompt = '';
    if (inp.type === 'checklist') {
      const heads = c.models.map(m =>
        `<th>${m.rank ? `<span class="cs-rank ${m.rank}">${RANK_LABEL[m.rank]}</span>` : ''}${esc(m.name)}</th>`).join('');
      const rows = inp.questions.map(q => {
        const cells = c.models.map(m => {
          const yes = q.answers[m.id] === 'Yes';
          return `<td class="${yes ? 'if-yes' : 'if-no'}">${yes ? '✓' : '✗'}</td>`;
        }).join('');
        return `<tr><td class="q-n">${q.n}</td><td class="q-t">${esc(q.text)}</td>${cells}</tr>`;
      }).join('');
      prompt = (inp.spans ? annotatedPrompt(inp, c.models) : '') + `<details class="cs-prompt" open><summary>Instruction-following checklist — ${inp.questions.length} yes/no questions</summary>
        <div class="cs-table-scroll" tabindex="0" role="region" aria-label="Scroll instruction-following checklist horizontally"><table class="cs-checklist"><thead><tr><th class="q-n">#</th><th>Question</th>${heads}</tr></thead><tbody>${rows}</tbody></table></div></details>`;
    }
    if (inp.type === 'annotated-prompt') prompt = annotatedPrompt(inp, c.models);
    if (inp.type === 'prompt' && inp.prompt) {
      if (inp.spans) prompt = annotatedPrompt(inp,c.models);
      else if (coverage) prompt = coveragePrompt(inp);
      else prompt = `<details class="cs-prompt"${['instr','fp'].includes(c.family_key) || inp.show ? ' open' : ''}><summary>Editing instruction</summary><p class="cs-prompt-body">${esc(inp.prompt)}</p></details>`;
    }
    if (!media && !prompt) return '';
    // media-only blocks (keyframe / clip) centre the reference in the panel
    const cls = !media ? ' cs-input-only' + (inp.type === 'checklist' ? ' cs-input-stack' : '') : !prompt ? ' cs-media-only' : '';
    return `<div class="cs-input${cls}${coverage ? ' cov-prompt-block' : ''}">${media}${prompt}</div>`;
  }

  function videoCell(c, m, i) {
    if (m.unavailable) return `<figure class="cs-cell"><div class="cs-video cs-unavailable">No available MP4</div><figcaption><b>${esc(m.name)}</b><p>Unavailable output; not a zero score.</p></figcaption></figure>`;
    const rank = m.rank ? `<span class="cs-rank ${m.rank}">${RANK_LABEL[m.rank]}</span>` : '';
    let box;
    if (m.poster) {  // still frame: click to enlarge
      box = `<button class="cs-video" type="button" data-zoom="${i}" aria-label="Enlarge ${esc(m.name)} output">
        <img src="${esc(m.poster)}" loading="lazy" alt="${esc(m.name)} output frame"></button>`;
    } else {  // video plays in place; the corner button opens the lightbox
      const audioLabel = m.id === 'source' ? 'Source' : coverage ? 'Edited' : m.name;
      box = `<div class="cs-video cs-video-live">
        <video src="${esc(m.video)}" controls playsinline preload="none" poster="${esc(m.vposter || '')}" data-audio-label="${esc(audioLabel)}"></video>
        <button class="cs-zoom" type="button" data-zoom="${i}" aria-label="Enlarge ${esc(m.name)} output"></button></div>`;
    }
    return `<figure class="cs-cell">
      ${box}
      <figcaption>
        <span class="cs-model">${rank}<b>${esc(m.name)}</b></span>
        ${c.metrics.length ? `<span class="cs-scores">${scoreChips(m, c)}</span>` : ''}
        ${m.canonical_time != null ? `<small>Scored frame: ${Number(m.canonical_time).toFixed(2)}s</small>` : ''}
      </figcaption>
    </figure>`;
  }

  function subclassBlock(c) {
    if (!coverage || c.taxonomy) return '';
    const unique = new Map();
    for (const taxonomy of c.taxonomy_paths || (c.taxonomy ? [c.taxonomy] : [])) {
      const key = `${taxonomy.aspect}:${taxonomy.concept_key}`;
      if (!unique.has(key)) unique.set(key, taxonomy);
    }
    if (!unique.size) return '';
    const chips = [...unique.values()].map(taxonomy =>
      `<span class="cs-subclass" title="${esc(taxonomy.operation)}">${esc(taxonomy.aspect === 'Visual Effects' ? 'Effects' : taxonomy.aspect)} → ${esc(taxonomy.operation_short_label)}</span>`).join('');
    return `<div class="cs-subclasses"><span class="cs-subclass-heading">${unique.size > 1 ? 'Subclasses' : 'Subclass'}</span>${chips}</div>`;
  }

  function render() {
    const c = C.cases[flat[caseIdx]];
    const tags = [`<span class="cs-tag">${esc(c.task_label || TASK_LABEL[c.task])}</span>`];
    const kind = c.models[0]?.media_kind;
    if (kind === 'full' || kind === 'excerpt') {
      tags.push(`<span class="cs-tag cs-tag-media">${kind === 'full' ? 'Full video' : 'Excerpt'}</span>`);
    }
    if (c.metrics.length && c.subtitle_metrics !== false) tags.push(`<span class="cs-tag">Metrics: ${c.metrics.map(k => `${k} (${esc(metricName(k))})`).join(', ')}</span>`);
    const heading = coverage ? c.title : c.label;
    const analysis = coverage ? c.comparison : c.desc;
    playback?.stop();
    $('cs-panel').querySelectorAll('video').forEach(v => v.pause());
    if (coverage) $('cs-panel').dataset.caseKey = c.key;
    $('cs-panel').innerHTML = `
      <header class="cs-head"><h4>${esc(heading)}</h4>${heading !== c.title ? `<p class="cs-desc">${esc(c.title)}</p>` : ''}
        ${subclassBlock(c)}
        <div class="cs-meta">${tags.join('')}</div>
        ${analysis ? `<p class="cs-desc cs-analysis">${esc(analysis)}</p>` : ''}</header>
      ${inputBlock(c)}
      ${c.individual_playback ? '' : `<div class="cs-playback" data-playback="stopped">
        <button type="button" class="cs-play-all" aria-pressed="false" title="Play the visible videos together from the beginning">Play all</button>
        ${c.evidence_window ? `<button type="button" class="cs-play-evidence" aria-pressed="false">Play ${c.evidence_window.map(esc).join('–')} s</button>` : ''}
        <div class="cs-audio-picker">
          <span>Audio</span><div class="cs-audio-tracks" role="group" aria-label="Audio track"></div>
        </div>
        <span role="status" aria-live="polite"></span>
      </div>`}
      <div class="cs-grid${c.family_key === 'experiments' ? ' cs-grid-experiment' : ''}">${c.models.map((m, i) => videoCell(c, m, i)).join('')}</div>`;
    playback = playbackControls($('cs-panel'), c.evidence_window);
    $('cs-panel').querySelectorAll('[data-zoom]').forEach(b =>
      b.addEventListener('click', () => openViewer(Number(b.dataset.zoom))));
    chipRow();
  }

  /* ---------- lightbox ---------- */
  function openViewer(i) {
    together?.stop();
    document.querySelectorAll('video').forEach(v=>v.pause());
    viewerTrigger = document.activeElement;
    viewerModule = prefix;
    zoom = i;
    $('cs-lightbox').hidden = false;
    document.body.style.overflow = 'hidden';
    showViewer();
  }
  function closeViewer() {
    zoom = -1;
    $('cs-lightbox').hidden = true;
    $('cs-lb-video').removeAttribute('src');
    $('cs-lb-video').load();
    document.body.style.overflow = '';
    viewerModule = null;
    viewerTrigger?.focus({preventScroll: true});
  }
  function showViewer() {
    const c = C.cases[flat[caseIdx]];
    const m = c.models[zoom];
    const vid = $('cs-lb-video'), img = $('cs-lb-img');
    if (m.poster) {
      vid.hidden = true; vid.removeAttribute('src'); vid.load();
      img.hidden = false; img.src = m.poster; img.alt = `${m.name} output frame`;
    } else {
      img.hidden = true; img.removeAttribute('src');
      vid.hidden = false; vid.src = m.video;
    }
    $('cs-lb-cap').textContent = `${coverage ? c.title : c.label || c.title} — ${m.name}` +
      (m.rank ? ` (${RANK_LABEL[m.rank]})` : '') +
      ` (${zoom + 1}/${c.models.length})`;
  }
  function stepViewer(d) {
    const c = C.cases[flat[caseIdx]];
    do { zoom = (zoom + d + c.models.length) % c.models.length; } while (c.models[zoom].unavailable);
    showViewer();
  }
  function stepCase(d) {
    const key = flat[caseIdx];
    const choices = coverage ? coveragePath(key).aspect.cases : flat;
    if (choices.length > 1) selectCase(choices[(choices.indexOf(key) + d + choices.length) % choices.length]);
  }
  $('cs-lb-prev').addEventListener('click', () => stepViewer(-1));
  $('cs-lb-next').addEventListener('click', () => stepViewer(1));
  $('cs-lb-close').addEventListener('click', closeViewer);
  $('cs-lightbox').addEventListener('click', e => { if (e.target === e.currentTarget) closeViewer(); });
  document.addEventListener('keydown', e => {
    if (viewerModule && viewerModule !== prefix) return;
    if ($('cs-lightbox').hidden) {
      if (activeModule !== prefix || !e.target.closest('.cs-module') || e.target.closest('video,button,input,textarea,select,[contenteditable]')) return;
      if (e.key === 'ArrowLeft') stepCase(-1);
      if (e.key === 'ArrowRight') stepCase(1);
      return;
    }
    if (e.key === 'Escape') closeViewer();
    if (e.key === 'ArrowLeft') stepViewer(-1);
    if (e.key === 'ArrowRight') stepViewer(1);
  });

  render();
  return selectCase;
  }
  document.addEventListener('play',event=>{
    if(event.target.tagName!=='VIDEO')return;
    if(together?.videos.includes(event.target))return;
    together?.stop(); event.target.muted=false;
    document.querySelectorAll('video').forEach(v=>{if(v!==event.target)v.pause();});
  },true);
  mount(window.AVCODEEDIT_EVALUATION, 'cs');
  mount(window.AVCODEEDIT_COVERAGE, 'cov', true);
})();
