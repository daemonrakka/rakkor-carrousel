/**
 * Rakkor - Carrousel Editor Add-on (v1.2.0)
 * Registers the "carousel" widget into Rakkor Core (window.RakkorEditor) with:
 * - Native WordPress TinyMCE + HTML (Quicktags) editor modal per slide
 * - Image focal-point cropping (X/Y % + Zoom scale)
 * - Slide repeater (min 3, unlimited), responsive heights, timer & modular effects
 */
(function () {
  'use strict';

  if (!window.RakkorEditor) return;

  const EDITOR_ID = 'rkCarrouselTinymce';
  let previewSlideIdx = 0;
  let modalEl = null;
  let activeSlideRef = null;
  let activeApiRef = null;

  function makeDefaultSlide(num) {
    return {
      url: '',
      attachmentId: 0,
      alt: `Diapositive ${num}`,
      link: '',
      target: '_self',
      cropX: 50,
      cropY: 50,
      cropScale: 1.0,
      overlayText: '',
      overlayFontSize: '24px',
      overlayWeight: '600',
      overlayItalic: false,
      overlayColor: '#FFFFFF',
      overlayBg: 'rgba(15, 10, 32, 0.55)',
      overlayPosition: 'bottom-left',
      overlayAlign: 'left',
    };
  }

  function ensureModal() {
    if (modalEl) return modalEl;

    const backdrop = document.createElement('div');
    backdrop.className = 'rk-tmce-backdrop';
    backdrop.id = 'rkTmceBackdrop';
    backdrop.innerHTML = `
      <div class="rk-tmce-modal" role="dialog" aria-modal="true" aria-labelledby="rkTmceTitle">
        <div class="rk-tmce-modal__head">
          <h3 class="rk-tmce-modal__title" id="rkTmceTitle">Éditeur TinyMCE / HTML — Texte superposé</h3>
          <button type="button" class="rk-mini-btn" id="rkTmceClose" title="Fermer">✕</button>
        </div>
        <div class="rk-tmce-modal__body">
          <textarea id="${EDITOR_ID}" rows="10"></textarea>
        </div>
        <div class="rk-tmce-modal__footer">
          <span class="rk-tmce-modal__hint">Utilisez les onglets <strong>Visuel</strong> (TinyMCE) ou <strong>Texte</strong> (HTML brut).</span>
          <div class="rk-tmce-modal__btns">
            <button type="button" class="rk-btn" id="rkTmceClear">Vider</button>
            <button type="button" class="rk-btn" id="rkTmceCancel">Annuler</button>
            <button type="button" class="rk-btn rk-btn--primary" id="rkTmceApply">Appliquer</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.querySelector('#rkTmceClose').onclick = closeTinyMCEModal;
    backdrop.querySelector('#rkTmceCancel').onclick = closeTinyMCEModal;
    backdrop.querySelector('#rkTmceClear').onclick = () => {
      if (window.tinymce && window.tinymce.get(EDITOR_ID)) {
        window.tinymce.get(EDITOR_ID).setContent('');
      }
      const ta = document.getElementById(EDITOR_ID);
      if (ta) ta.value = '';
    };
    backdrop.querySelector('#rkTmceApply').onclick = () => {
      let html = '';
      if (window.wp && window.wp.editor && typeof window.wp.editor.getContent === 'function') {
        html = window.wp.editor.getContent(EDITOR_ID) || '';
      } else {
        const ta = document.getElementById(EDITOR_ID);
        html = ta ? ta.value : '';
      }
      if (activeSlideRef && activeApiRef) {
        activeSlideRef.overlayText = html.trim();
        activeApiRef.pushHistory();
        activeApiRef.renderAll();
      }
      closeTinyMCEModal();
    };

    modalEl = backdrop;
    return modalEl;
  }

  function destroyTinyMCEInstance() {
    try {
      if (window.wp && window.wp.editor && typeof window.wp.editor.remove === 'function') {
        window.wp.editor.remove(EDITOR_ID);
      } else if (window.tinymce && window.tinymce.get(EDITOR_ID)) {
        window.tinymce.get(EDITOR_ID).remove();
      }
    } catch (e) {}
  }

  function closeTinyMCEModal() {
    destroyTinyMCEInstance();
    if (modalEl) {
      modalEl.classList.remove('is-open');
    }
    activeSlideRef = null;
    activeApiRef = null;
  }

  function openTinyMCEModal(slide, slideIndex, api) {
    const backdrop = ensureModal();
    destroyTinyMCEInstance();

    activeSlideRef = slide;
    activeApiRef = api;
    previewSlideIdx = slideIndex;

    const titleEl = backdrop.querySelector('#rkTmceTitle');
    if (titleEl) {
      titleEl.textContent = `Éditeur TinyMCE / HTML — Diapositive #${slideIndex + 1}`;
    }

    const ta = document.getElementById(EDITOR_ID);
    const raw = String(slide.overlayText || '');
    ta.value = raw && raw.indexOf('<') === -1 ? raw.replace(/\n/g, '<br>') : raw;

    backdrop.classList.add('is-open');

    if (window.wp && window.wp.editor && typeof window.wp.editor.initialize === 'function') {
      const defaults =
        typeof window.wp.editor.getDefaultSettings === 'function'
          ? window.wp.editor.getDefaultSettings()
          : { tinymce: {} };

      const basePlugins = (defaults.tinymce && defaults.tinymce.plugins) || 'lists,paste,tabfocus,textcolor,wordpress,wplink';
      const pluginSet = Array.from(
        new Set(
          String(basePlugins)
            .split(/[\s,]+/)
            .concat(['lists', 'textcolor', 'colorpicker', 'hr', 'charmap', 'wordpress', 'wplink'])
            .filter(Boolean)
        )
      ).join(',');

      window.wp.editor.initialize(EDITOR_ID, {
        tinymce: Object.assign({}, defaults.tinymce || {}, {
          wpautop: true,
          height: 300,
          menubar: false,
          wordpress_adv_hidden: false,
          plugins: pluginSet,
          toolbar1: 'formatselect fontselect fontsizeselect | bold italic underline strikethrough | alignleft aligncenter alignright alignjustify',
          toolbar2: 'forecolor backcolor | bullist numlist blockquote hr | outdent indent | link unlink charmap | removeformat undo redo',
          fontsize_formats: '12px 14px 16px 18px 20px 24px 28px 32px 40px 48px 60px',
          content_style:
            'body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 16px; line-height: 1.45; color: #FFFFFF; background: #1E1636; padding: 12px; } a { color: #FBBF24; } blockquote { border-left: 3px solid #F97316; padding-left: 10px; margin: 8px 0; }',
          setup(editor) {
            editor.on('init', () => {
              editor.setContent(ta.value);
            });
          },
        }),
        quicktags: true,
        mediaButtons: false,
      });
    }
  }

  window.RakkorEditor.registerWidget('carousel', {
    icon: '◫',
    label: 'Carrousel',

    create({ uid, baseStyle, baseAdv }) {
      return {
        id: uid('w'),
        type: 'carousel',
        content: {
          slides: [makeDefaultSlide(1), makeDefaultSlide(2), makeDefaultSlide(3)],
          heightDesktop: '460px',
          heightTablet: '360px',
          heightMobile: '260px',
          delay: 5,
          speed: 650,
          effect: 'classic-left',
          fadeEnabled: false,
          fadeDuration: 500,
        },
        style: { ...baseStyle, borderRadius: '18px' },
        advanced: baseAdv,
      };
    },

    renderCanvas(container, w, { frame, esc }) {
      const slides = Array.isArray(w.content.slides) && w.content.slides.length >= 3 ? w.content.slides : [makeDefaultSlide(1)];
      const safeIdx = Math.min(previewSlideIdx, slides.length - 1);
      const activeSlide = slides[safeIdx] || {};

      let previewH = w.content.heightDesktop || '460px';
      if (frame && frame.classList.contains('vp-tablet')) previewH = w.content.heightTablet || previewH;
      if (frame && frame.classList.contains('vp-mobile')) previewH = w.content.heightMobile || previewH;

      const dotsHtml = slides
        .map((_, idx) => `<span class="rk-carousel__dot ${idx === safeIdx ? 'is-active' : ''}"></span>`)
        .join('');

      const cx = activeSlide.cropX ?? 50;
      const cy = activeSlide.cropY ?? 50;
      const sc = activeSlide.cropScale ?? 1.0;

      const slideMedia = activeSlide.url
        ? `<img class="rk-carousel__img" src="${esc(activeSlide.url)}" alt="${esc(activeSlide.alt)}" style="object-position:${cx}% ${cy}%;transform-origin:${cx}% ${cy}%;transform:scale(${sc});" />`
        : `<div class="rk-carousel__placeholder"><span>Diapositive #${safeIdx + 1} / ${slides.length} • ${esc(w.content.effect)}${w.content.fadeEnabled ? ' + fade' : ''}</span></div>`;

      const ovRaw = String(activeSlide.overlayText || '').trim();
      const ovContent = ovRaw
        ? (ovRaw.indexOf('<') !== -1 ? ovRaw : esc(ovRaw).replace(/\n/g, '<br>'))
        : '';

      const overlayHtml = ovContent
        ? `<div class="rk-carousel__overlay rk-pos--${esc(activeSlide.overlayPosition || 'bottom-left')}">
             <div class="rk-carousel__caption" style="font-size:${esc(activeSlide.overlayFontSize || '24px')};font-weight:${esc(activeSlide.overlayWeight || '600')};font-style:${activeSlide.overlayItalic ? 'italic' : 'normal'};color:${esc(activeSlide.overlayColor || '#FFFFFF')};background-color:${esc(activeSlide.overlayBg || 'rgba(15, 10, 32, 0.55)')};text-align:${esc(activeSlide.overlayAlign || 'left')};">${ovContent}</div>
           </div>`
        : '';

      container.innerHTML = `
        <div class="rk-carousel" style="height:${esc(previewH)};border-radius:${esc(w.style.borderRadius || '18px')};">
          <div class="rk-carousel__track">
            <div class="rk-carousel__slide is-active">${slideMedia}${overlayHtml}</div>
          </div>
          <span class="rk-carousel__nav rk-carousel__nav--prev" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><polygon points="11,2 4,8 11,14" fill="currentColor"/></svg></span>
          <span class="rk-carousel__nav rk-carousel__nav--next" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><polygon points="5,2 12,8 5,14" fill="currentColor"/></svg></span>
          <div class="rk-carousel__dots">${dotsHtml}</div>
        </div>
      `;
    },

    renderInspector(body, obj, helpers, api) {
      const { addField, mkText, mkColor, mkSelect, mkCheckbox, mkRange } = helpers;

      if (!Array.isArray(obj.content.slides)) obj.content.slides = [];
      while (obj.content.slides.length < 3) {
        obj.content.slides.push(makeDefaultSlide(obj.content.slides.length + 1));
      }

      const repHeader = document.createElement('div');
      repHeader.style.cssText = 'font-size:0.74rem;font-weight:700;color:var(--rk-muted);text-transform:uppercase;letter-spacing:0.04em;margin-bottom:8px;';
      repHeader.textContent = `Diapositives (${obj.content.slides.length} — min. 3)`;
      body.appendChild(repHeader);

      const repList = document.createElement('div');
      repList.className = 'rk-repeater-list';

      obj.content.slides.forEach((slide, idx) => {
        const card = document.createElement('div');
        card.className = 'rk-repeater-item';
        if (idx === previewSlideIdx) {
          card.style.borderColor = '#F97316';
        }

        const head = document.createElement('div');
        head.className = 'rk-repeater-item__head';
        const lbl = document.createElement('span');
        lbl.textContent = `Diapositive #${idx + 1}`;
        lbl.style.cursor = 'pointer';
        lbl.onclick = () => { previewSlideIdx = idx; api.renderAll(); };

        const headActions = document.createElement('div');
        headActions.style.display = 'flex';
        headActions.style.gap = '4px';

        const eyeBtn = document.createElement('button');
        eyeBtn.type = 'button';
        eyeBtn.className = 'rk-mini-btn';
        eyeBtn.textContent = idx === previewSlideIdx ? '👁 Actif' : '👁';
        eyeBtn.title = 'Prévisualiser cette diapo';
        eyeBtn.onclick = () => { previewSlideIdx = idx; api.renderAll(); };

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'rk-mini-btn';
        delBtn.textContent = '✕';
        delBtn.disabled = obj.content.slides.length <= 3;
        delBtn.style.opacity = delBtn.disabled ? '0.35' : '1';
        delBtn.onclick = () => {
          if (obj.content.slides.length <= 3) return;
          obj.content.slides.splice(idx, 1);
          if (previewSlideIdx >= obj.content.slides.length) previewSlideIdx = 0;
          api.pushHistory();
          api.renderAll();
        };

        headActions.append(eyeBtn, delBtn);
        head.append(lbl, headActions);
        card.appendChild(head);

        if (slide.url) {
          const thumb = document.createElement('img');
          thumb.className = 'rk-repeater-item__thumb';
          thumb.src = slide.url;
          thumb.alt = slide.alt || '';
          thumb.style.objectPosition = `${slide.cropX ?? 50}% ${slide.cropY ?? 50}%`;
          card.appendChild(thumb);
        }

        const mediaBtn = document.createElement('button');
        mediaBtn.type = 'button';
        mediaBtn.className = 'rk-btn';
        mediaBtn.style.cssText = 'width:100%;justify-content:center;margin-bottom:8px;font-size:0.78rem;';
        mediaBtn.textContent = slide.url ? 'Changer l’image (wp.media)' : 'Choisir une image (wp.media)';
        mediaBtn.onclick = () => {
          if (!window.wp || !window.wp.media) {
            api.showToast('Médiathèque WP indisponible', true);
            return;
          }
          const frame = window.wp.media({
            title: `Image — Diapositive #${idx + 1}`,
            button: { text: 'Utiliser cette image' },
            multiple: false,
            library: { type: 'image' },
          });
          frame.on('select', () => {
            const att = frame.state().get('selection').first().toJSON();
            slide.url = att.url || '';
            slide.attachmentId = att.id || 0;
            if (att.alt) slide.alt = att.alt;
            previewSlideIdx = idx;
            api.pushHistory();
            api.renderAll();
          });
          frame.open();
        };
        card.appendChild(mediaBtn);

        const mkSub = (labelText, inputEl) => {
          const f = document.createElement('div');
          f.className = 'rk-field';
          f.style.marginBottom = '8px';
          const l = document.createElement('label');
          l.textContent = labelText;
          f.append(l, inputEl);
          card.appendChild(f);
        };

        // Image Crop controls
        mkSub('Recadrage horizontal (X %)', mkRange(slide.cropX ?? 50, 0, 100, 1, (v) => { slide.cropX = Math.round(v); previewSlideIdx = idx; }, '%'));
        mkSub('Recadrage vertical (Y %)', mkRange(slide.cropY ?? 50, 0, 100, 1, (v) => { slide.cropY = Math.round(v); previewSlideIdx = idx; }, '%'));
        mkSub('Zoom recadrage (1.0 à 2.0)', mkRange(slide.cropScale ?? 1.0, 1.0, 2.0, 0.05, (v) => { slide.cropScale = v; previewSlideIdx = idx; }, 'x'));

        // TinyMCE + HTML Modal launcher & preview snippet
        const tmceBox = document.createElement('div');
        const previewSnippet = document.createElement('div');
        previewSnippet.className = 'rk-rt-preview-box';
        const plainPreview = String(slide.overlayText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        previewSnippet.textContent = plainPreview ? plainPreview.slice(0, 140) : '';

        const openTmceBtn = document.createElement('button');
        openTmceBtn.type = 'button';
        openTmceBtn.className = 'rk-btn rk-btn--primary';
        openTmceBtn.style.cssText = 'width:100%;justify-content:center;font-size:0.78rem;';
        openTmceBtn.textContent = '✏️ Éditer le texte (TinyMCE / HTML)';
        openTmceBtn.onclick = () => openTinyMCEModal(slide, idx, api);

        tmceBox.append(previewSnippet, openTmceBtn);
        mkSub('Texte superposé (TinyMCE / HTML)', tmceBox);

        mkSub('Taille de base du bloc (ex. 24px)', mkText(slide.overlayFontSize || '24px', (v) => { slide.overlayFontSize = v; previewSlideIdx = idx; }));
        mkSub('Couleur par défaut', mkColor(slide.overlayColor || '#FFFFFF', (v) => { slide.overlayColor = v; previewSlideIdx = idx; }));
        mkSub('Fond derrière le texte', mkColor(slide.overlayBg || 'rgba(15, 10, 32, 0.55)', (v) => { slide.overlayBg = v; previewSlideIdx = idx; }));
        mkSub('Position du bloc texte', mkSelect(slide.overlayPosition || 'bottom-left', [
          ['top-left', 'Haut — Gauche'],
          ['top-center', 'Haut — Centre'],
          ['top-right', 'Haut — Droite'],
          ['center-left', 'Centre — Gauche'],
          ['center', 'Centre — Centré'],
          ['center-right', 'Centre — Droite'],
          ['bottom-left', 'Bas — Gauche'],
          ['bottom-center', 'Bas — Centre'],
          ['bottom-right', 'Bas — Droite'],
        ], (v) => { slide.overlayPosition = v; previewSlideIdx = idx; }));
        mkSub('Alignement du texte', mkSelect(slide.overlayAlign || 'left', [
          ['left', 'Gauche'],
          ['center', 'Centré'],
          ['right', 'Droite'],
        ], (v) => { slide.overlayAlign = v; previewSlideIdx = idx; }));

        // Link & target
        mkSub('Lien associé (URL)', mkText(slide.link || '', (v) => slide.link = v, 'url'));
        mkSub('Cible du lien', mkSelect(slide.target || '_self', [['_self', 'Onglet en cours (_self)'], ['_blank', 'Nouvel onglet (_blank)']], (v) => slide.target = v));

        repList.appendChild(card);
      });

      body.appendChild(repList);

      const addSlideBtn = document.createElement('button');
      addSlideBtn.type = 'button';
      addSlideBtn.className = 'rk-btn rk-btn--primary';
      addSlideBtn.style.cssText = 'width:100%;justify-content:center;margin-bottom:16px;';
      addSlideBtn.textContent = '+ Ajouter une diapositive';
      addSlideBtn.onclick = () => {
        obj.content.slides.push(makeDefaultSlide(obj.content.slides.length + 1));
        previewSlideIdx = obj.content.slides.length - 1;
        api.pushHistory();
        api.renderAll();
      };
      body.appendChild(addSlideBtn);

      addField('Hauteur Desktop (px, vh, %)', mkText(obj.content.heightDesktop || '460px', (v) => obj.content.heightDesktop = v));
      addField('Hauteur Tablette (px, vh, %)', mkText(obj.content.heightTablet || '360px', (v) => obj.content.heightTablet = v));
      addField('Hauteur Mobile (px, vh, %)', mkText(obj.content.heightMobile || '260px', (v) => obj.content.heightMobile = v));

      addField('Délai d’affichage (secondes, 1 à 60)', mkText(obj.content.delay || 5, (v) => obj.content.delay = Math.max(1, Math.min(60, parseInt(v, 10) || 5)), 'number'));
      addField('Durée de transition (ms)', mkText(obj.content.speed || 650, (v) => obj.content.speed = Math.max(150, Math.min(3000, parseInt(v, 10) || 650)), 'number'));

      addField('Effet de transition', mkSelect(obj.content.effect || 'classic-left', [
        ['classic-left', 'Classique — Glissé gauche'],
        ['classic-right', 'Classique — Glissé droite'],
        ['classic-up', 'Classique — Glissé haut'],
        ['classic-down', 'Classique — Glissé bas'],
        ['diagonal-tl-br', 'Diagonale — Haut-gauche → Bas-droite'],
        ['diagonal-br-tl', 'Diagonale — Bas-droite → Haut-gauche'],
        ['crashzoom-in', 'CrashZoom — Zoom avant'],
        ['crashzoom-out', 'CrashZoom — Zoom arrière'],
      ], (v) => obj.content.effect = v));

      mkCheckbox('Activer le fondu enchaîné (Crossfade)', !!obj.content.fadeEnabled, (v) => obj.content.fadeEnabled = v);
      addField('Durée du fondu enchaîné (ms)', mkText(obj.content.fadeDuration || 500, (v) => obj.content.fadeDuration = Math.max(100, Math.min(3000, parseInt(v, 10) || 500)), 'number'));
    },
  });
})();
